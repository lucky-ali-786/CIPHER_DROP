/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  X,
  Download,
  Eye,
  ShieldCheck,
  Lock,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Maximize2,
  Minimize2,
  Copy,
  Check,
  Search,
  ChevronLeft,
  ChevronRight,
  FileText,
  FileCode,
  FileSpreadsheet,
  FileArchive,
  Image as ImageIcon,
  Music,
  Video,
  AlertTriangle,
  Loader2,
  WrapText,
  Sparkles,
  ExternalLink,
  Table,
  Hash,
} from 'lucide-react';
import { useVault } from '../context/VaultContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { unwrapAndDecryptFile } from '../crypto/vaultCrypto.js';
import * as api from '../api/apiClient.js';

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function bufferToHexDump(buffer, maxBytes = 128) {
  if (!buffer) return [];
  const view = new Uint8Array(buffer.slice(0, maxBytes));
  const lines = [];
  for (let i = 0; i < view.length; i += 16) {
    const chunk = view.slice(i, i + 16);
    const hexParts = [];
    let asciiPart = '';
    for (let j = 0; j < 16; j++) {
      if (j < chunk.length) {
        const byte = chunk[j];
        hexParts.push(byte.toString(16).padStart(2, '0'));
        asciiPart += byte >= 32 && byte <= 126 ? String.fromCharCode(byte) : '.';
      } else {
        hexParts.push('  ');
      }
    }
    const offset = i.toString(16).padStart(4, '0');
    lines.push({
      offset,
      hex: hexParts.slice(0, 8).join(' ') + '  ' + hexParts.slice(8).join(' '),
      ascii: asciiPart,
    });
  }
  return lines;
}

export default function FilePreviewModal({
  isOpen,
  file,
  files = [],
  onClose,
  onDownload,
  onNavigateFile,
}) {
  const { mvk, isVaultUnlocked, setIsLockModalOpen } = useVault();
  const { toast } = useToast();

  const [isDecrypting, setIsDecrypting] = useState(false);
  const [error, setError] = useState(null);
  const [decryptedBlobUrl, setDecryptedBlobUrl] = useState(null);
  const [decryptedText, setDecryptedText] = useState(null);
  const [decryptedHash, setDecryptedHash] = useState('');
  const [hexDump, setHexDump] = useState([]);
  const [rawDecryptedBuffer, setRawDecryptedBuffer] = useState(null);

  // Image viewer controls
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [imageDimensions, setImageDimensions] = useState(null);
  const [showCheckerboard, setShowCheckerboard] = useState(true);

  // Text viewer controls
  const [copied, setCopied] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);
  const [isWordWrap, setIsWordWrap] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showPrettyJson, setShowPrettyJson] = useState(false);
  const [viewAsTable, setViewAsTable] = useState(false);

  // Fullscreen container
  const [isFullscreen, setIsFullscreen] = useState(false);
  const modalContainerRef = useRef(null);
  const objectUrlRef = useRef(null);

  // Filter list of clean files for Next/Previous navigation
  const cleanFiles = useMemo(() => {
    return (files || []).filter((f) => f.scanStatus === 'CLEAN');
  }, [files]);

  const currentIndex = useMemo(() => {
    if (!file) return -1;
    return cleanFiles.findIndex((f) => (f._id || f.id) === (file._id || file.id));
  }, [cleanFiles, file]);

  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < cleanFiles.length - 1;

  // File type detection
  const fileName = file?.originalName || file?.name || 'document';
  const fileExt = fileName.split('.').pop()?.toLowerCase() || '';
  const mime = file?.mimeType || '';

  const isImage =
    mime.startsWith('image/') ||
    ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico'].includes(fileExt);

  const isPdf = mime.includes('pdf') || fileExt === 'pdf';

  const isAudio =
    mime.startsWith('audio/') ||
    ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'].includes(fileExt);

  const isVideo =
    mime.startsWith('video/') ||
    ['mp4', 'webm', 'ogv', 'mov'].includes(fileExt);

  const isCsv = mime.includes('csv') || fileExt === 'csv';

  const isJson =
    mime.includes('json') || fileExt === 'json';

  const isCodeOrText =
    mime.startsWith('text/') ||
    isJson ||
    isCsv ||
    [
      'txt',
      'md',
      'markdown',
      'js',
      'jsx',
      'ts',
      'tsx',
      'json',
      'html',
      'css',
      'py',
      'sh',
      'yaml',
      'yml',
      'xml',
      'sql',
      'env',
      'log',
      'ini',
      'conf',
    ].includes(fileExt);

  // Cleanup object URLs to purge decrypted streams from memory
  const revokeCurrentUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const resetViewerState = useCallback(() => {
    revokeCurrentUrl();
    setDecryptedBlobUrl(null);
    setDecryptedText(null);
    setDecryptedHash('');
    setHexDump([]);
    setRawDecryptedBuffer(null);
    setZoom(1);
    setRotation(0);
    setImageDimensions(null);
    setSearchQuery('');
    setShowPrettyJson(false);
    setViewAsTable(false);
    setError(null);
  }, [revokeCurrentUrl]);

  // Decrypt on mount or when active file changes
  useEffect(() => {
    if (!isOpen || !file) {
      resetViewerState();
      return;
    }

    if (!isVaultUnlocked || !mvk) {
      setIsLockModalOpen(true);
      return;
    }

    let isCancelled = false;

    async function decryptStream() {
      setIsDecrypting(true);
      setError(null);
      resetViewerState();

      try {
        const fileId = file._id || file.id;
        const envelope = await api.downloadEncryptedFile(fileId);

        if (!envelope.userEncryptedDEK || !envelope.ivBase64) {
          throw new Error('Cryptographic envelope headers missing.');
        }

        // Decrypt ciphertext using in-memory MVK
        const decryptedBuffer = await unwrapAndDecryptFile(
          envelope.encryptedArrayBuffer,
          envelope.ivBase64,
          envelope.userEncryptedDEK,
          mvk
        );

        if (isCancelled) return;

        setRawDecryptedBuffer(decryptedBuffer);

        // Compute SHA-256 fingerprint of plaintext stream
        try {
          const hashBuffer = await crypto.subtle.digest('SHA-256', decryptedBuffer);
          const hashArray = Array.from(new Uint8Array(hashBuffer));
          const hashHex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
          setDecryptedHash(hashHex);
        } catch (hErr) {
          console.warn('Hash computation failed:', hErr);
        }

        // Build Hex Dump preview
        setHexDump(bufferToHexDump(decryptedBuffer, 128));

        // Create in-memory Blob and secure Object URL
        const detectedMime = envelope.mimeType || mime || 'application/octet-stream';
        const blob = new Blob([decryptedBuffer], { type: detectedMime });
        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;
        setDecryptedBlobUrl(url);

        // If text/code, decode UTF-8
        if (isCodeOrText) {
          try {
            const decoder = new TextDecoder('utf-8', { fatal: false });
            const textContent = decoder.decode(decryptedBuffer);
            setDecryptedText(textContent);
          } catch (textErr) {
            console.warn('UTF-8 decode failed for text file:', textErr);
          }
        }
      } catch (err) {
        if (!isCancelled) {
          console.error('Preview decryption failed:', err);
          setError(err.message || 'Decryption failed. Please check master vault key.');
        }
      } finally {
        if (!isCancelled) {
          setIsDecrypting(false);
        }
      }
    }

    decryptStream();

    return () => {
      isCancelled = true;
      revokeCurrentUrl();
    };
  }, [isOpen, file, mvk, isVaultUnlocked, setIsLockModalOpen, resetViewerState, revokeCurrentUrl, mime, isCodeOrText]);

  // Keyboard navigation & Esc to close
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && hasPrev) {
        e.preventDefault();
        const prevFile = cleanFiles[currentIndex - 1];
        if (prevFile && onNavigateFile) onNavigateFile(prevFile);
      } else if (e.key === 'ArrowRight' && hasNext) {
        e.preventDefault();
        const nextFile = cleanFiles[currentIndex + 1];
        if (nextFile && onNavigateFile) onNavigateFile(nextFile);
      } else if (e.key === '+' || e.key === '=') {
        if (isImage) {
          e.preventDefault();
          setZoom((z) => Math.min(z + 0.25, 4));
        }
      } else if (e.key === '-') {
        if (isImage) {
          e.preventDefault();
          setZoom((z) => Math.max(z - 0.25, 0.25));
        }
      } else if (e.key === '0') {
        if (isImage) {
          e.preventDefault();
          setZoom(1);
          setRotation(0);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, hasPrev, hasNext, currentIndex, cleanFiles, isImage, onClose, onNavigateFile]);

  const handleCopyText = async () => {
    if (!decryptedText) return;
    try {
      await navigator.clipboard.writeText(decryptedText);
      setCopied(true);
      toast.success('Plaintext copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      toast.error('Failed to copy to clipboard');
    }
  };

  const handleCopyHash = async () => {
    if (!decryptedHash) return;
    try {
      await navigator.clipboard.writeText(decryptedHash);
      setCopiedHash(true);
      toast.success('SHA-256 fingerprint copied');
      setTimeout(() => setCopiedHash(false), 2000);
    } catch (e) {
      toast.error('Failed to copy fingerprint');
    }
  };

  const toggleFullscreen = () => {
    if (!modalContainerRef.current) return;
    if (!isFullscreen) {
      if (modalContainerRef.current.requestFullscreen) {
        modalContainerRef.current.requestFullscreen();
      }
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
      setIsFullscreen(false);
    }
  };

  // Text search filter & lines
  const textLines = useMemo(() => {
    if (!decryptedText) return [];
    if (showPrettyJson && isJson) {
      try {
        const parsed = JSON.parse(decryptedText);
        return JSON.stringify(parsed, null, 2).split('\n');
      } catch (e) {
        return decryptedText.split('\n');
      }
    }
    return decryptedText.split('\n');
  }, [decryptedText, showPrettyJson, isJson]);

  // CSV Table rows parse
  const csvParsed = useMemo(() => {
    if (!isCsv || !decryptedText) return null;
    const lines = decryptedText.trim().split('\n').filter(Boolean);
    if (lines.length === 0) return null;
    const parseRow = (line) => {
      // Basic CSV parser
      const result = [];
      let insideQuote = false;
      let entry = '';
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
          insideQuote = !insideQuote;
        } else if (char === ',' && !insideQuote) {
          result.push(entry.trim());
          entry = '';
        } else {
          entry += char;
        }
      }
      result.push(entry.trim());
      return result;
    };
    const headers = parseRow(lines[0]);
    const rows = lines.slice(1, 101).map(parseRow); // Limit to 100 rows preview
    return { headers, rows, totalRows: lines.length - 1 };
  }, [isCsv, decryptedText]);

  // Text stats
  const textStats = useMemo(() => {
    if (!decryptedText) return null;
    const words = decryptedText.trim() ? decryptedText.trim().split(/\s+/).length : 0;
    const chars = decryptedText.length;
    const lines = textLines.length;
    return { words, chars, lines };
  }, [decryptedText, textLines]);

  if (!isOpen || !file) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-zinc-950/80 backdrop-blur-md animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="previewer-title"
    >
      <div
        ref={modalContainerRef}
        className={`relative w-full max-w-6xl h-[92vh] flex flex-col bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden transition-all ${
          isFullscreen ? 'h-full max-w-none rounded-none' : ''
        }`}
      >
        {/* Top Header Bar */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-zinc-200 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-zinc-900/60 shrink-0">
          {/* File Identity */}
          <div className="flex items-center gap-3 min-w-0 mr-3">
            <div className="h-9 w-9 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-600 dark:text-[#ffd439]">
              {isImage ? (
                <ImageIcon className="h-5 w-5" />
              ) : isPdf ? (
                <FileText className="h-5 w-5 text-rose-500" />
              ) : isCodeOrText ? (
                <FileCode className="h-5 w-5" />
              ) : isAudio ? (
                <Music className="h-5 w-5 text-cyan-500" />
              ) : isVideo ? (
                <Video className="h-5 w-5 text-indigo-500" />
              ) : (
                <FileArchive className="h-5 w-5" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="previewer-title"
                  className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-100 truncate"
                  title={fileName}
                >
                  {fileName}
                </h2>
                <span className="hidden sm:inline-flex px-2 py-0.5 rounded text-[10px] font-mono font-medium uppercase bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                  {fileExt || 'FILE'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                <span>{formatBytes(file.size)}</span>
                <span>•</span>
                <span className="hidden md:inline truncate max-w-[180px]">{mime}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-sans text-[11px] font-medium">
                  <ShieldCheck className="h-3 w-3" />
                  <span>Client-Side RAM Decrypted</span>
                </span>
              </div>
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Download Button */}
            {onDownload && (
              <button
                type="button"
                onClick={() => onDownload(file)}
                className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-700 dark:text-[#ffd439] transition-all cursor-pointer"
                title="Download decrypted file to disk"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Save to Disk</span>
              </button>
            )}

            {/* Fullscreen Toggle */}
            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title="Purge Decrypted RAM & Close (Esc)"
              aria-label="Close Preview"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Sub-toolbar (Content Specific) */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-2 border-b border-zinc-200/70 dark:border-zinc-800/60 bg-zinc-100/50 dark:bg-zinc-900/30 text-xs">
          {/* Left: Cryptographic Verification Badge */}
          <div className="flex items-center gap-2 overflow-hidden text-zinc-500 dark:text-zinc-400 font-mono text-[11px]">
            <span className="flex items-center gap-1.5 text-amber-600 dark:text-[#ffd439] font-medium shrink-0">
              <Lock className="h-3 w-3" />
              <span>AES-256-GCM</span>
            </span>
            {decryptedHash && (
              <>
                <span className="hidden sm:inline text-zinc-400 dark:text-zinc-600">•</span>
                <div className="hidden sm:flex items-center gap-1 truncate">
                  <span className="text-zinc-400 dark:text-zinc-500">SHA-256:</span>
                  <span className="truncate max-w-[120px] md:max-w-[200px]" title={decryptedHash}>
                    {decryptedHash.slice(0, 8)}...{decryptedHash.slice(-8)}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyHash}
                    className="p-0.5 text-zinc-400 hover:text-amber-500 transition-colors"
                    title="Copy full SHA-256 fingerprint"
                  >
                    {copiedHash ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Right: Controls tailored to document type */}
          <div className="flex items-center gap-1.5 ml-auto">
            {/* Image Controls */}
            {isImage && decryptedBlobUrl && (
              <>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(z - 0.25, 0.25))}
                  className="p-1.5 rounded-md hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors"
                  title="Zoom Out (-)"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="text-[11px] font-mono tabular-nums text-zinc-600 dark:text-zinc-300 px-1">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(z + 0.25, 4))}
                  className="p-1.5 rounded-md hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors"
                  title="Zoom In (+)"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setRotation(0);
                  }}
                  className="px-2 py-1 rounded-md text-[11px] font-medium hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors"
                  title="Reset Zoom (0)"
                >
                  100%
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="p-1.5 rounded-md hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors"
                  title="Rotate Clockwise"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowCheckerboard(!showCheckerboard)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    showCheckerboard
                      ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-[#ffd439]'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                  }`}
                  title="Toggle Grid / Transparency Background"
                >
                  Grid
                </button>
                {imageDimensions && (
                  <span className="hidden md:inline text-[11px] font-mono text-zinc-500 ml-1">
                    {imageDimensions.width} × {imageDimensions.height} px
                  </span>
                )}
              </>
            )}

            {/* Text / Code Controls */}
            {isCodeOrText && decryptedText && (
              <>
                {/* Search in text */}
                <div className="relative flex items-center">
                  <Search className="absolute left-2 h-3 w-3 text-zinc-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search text..."
                    className="w-28 sm:w-36 pl-6 pr-2 py-0.5 rounded-md text-[11px] bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-1 text-zinc-400 hover:text-zinc-600"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>

                {/* Wrap Text Toggle */}
                <button
                  type="button"
                  onClick={() => setIsWordWrap(!isWordWrap)}
                  className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    isWordWrap
                      ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-500 hover:bg-zinc-200/60 dark:hover:bg-zinc-800'
                  }`}
                  title="Toggle Word Wrap"
                >
                  <WrapText className="h-3 w-3" />
                  <span className="hidden sm:inline">Wrap</span>
                </button>

                {/* Pretty JSON Toggle */}
                {isJson && (
                  <button
                    type="button"
                    onClick={() => setShowPrettyJson(!showPrettyJson)}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                      showPrettyJson
                        ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-[#ffd439]'
                        : 'text-zinc-500 hover:bg-zinc-200/60 dark:hover:bg-zinc-800'
                    }`}
                  >
                    Format JSON
                  </button>
                )}

                {/* CSV Table Toggle */}
                {isCsv && (
                  <button
                    type="button"
                    onClick={() => setViewAsTable(!viewAsTable)}
                    className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                      viewAsTable
                        ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-[#ffd439]'
                        : 'text-zinc-500 hover:bg-zinc-200/60 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <Table className="h-3 w-3" />
                    <span>Table View</span>
                  </button>
                )}

                {/* Copy Plaintext */}
                <button
                  type="button"
                  onClick={handleCopyText}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-zinc-200/70 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 transition-colors"
                  title="Copy decrypted plaintext"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-500" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </>
            )}

            {/* PDF External Link button */}
            {isPdf && decryptedBlobUrl && (
              <a
                href={decryptedBlobUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium text-amber-700 dark:text-[#ffd439] bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 transition-colors"
                title="Open PDF in isolated viewer tab"
              >
                <ExternalLink className="h-3 w-3" />
                <span>Open in Tab</span>
              </a>
            )}
          </div>
        </div>

        {/* Main Preview Canvas Body */}
        <div className="relative flex-1 min-h-0 w-full overflow-hidden flex flex-col bg-zinc-100 dark:bg-zinc-950">
          {isDecrypting ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="relative mb-4">
                <div className="h-16 w-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center animate-pulse">
                  <Lock className="h-8 w-8 text-amber-500 dark:text-[#ffd439]" />
                </div>
                <Loader2 className="absolute -top-1 -right-1 h-6 w-6 animate-spin text-[#ffd439]" />
              </div>
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
                Decrypting Zero-Knowledge Envelope...
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm">
                Unwrapping data encryption key with in-memory Master Vault Key and deciphering AES-256-GCM ciphertext stream directly in browser RAM.
              </p>
            </div>
          ) : error ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="h-14 w-14 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center mb-4 text-rose-500">
                <AlertTriangle className="h-7 w-7" />
              </div>
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
                Decryption Failed
              </h3>
              <p className="text-xs text-rose-600 dark:text-rose-400 max-w-md mb-4 bg-rose-50 dark:bg-rose-950/40 p-3 rounded-xl border border-rose-200 dark:border-rose-900/50 font-mono">
                {error}
              </p>
              <button
                type="button"
                onClick={() => setIsLockModalOpen(true)}
                className="px-4 py-2 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
              >
                Unlock Vault with Master Password
              </button>
            </div>
          ) : isImage && decryptedBlobUrl ? (
            /* Image Viewer */
            <div
              className={`flex-1 overflow-auto flex items-center justify-center p-4 select-none ${
                showCheckerboard
                  ? 'bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:16px_16px]'
                  : 'bg-zinc-900'
              }`}
            >
              <div
                style={{
                  transform: `scale(${zoom}) rotate(${rotation}deg)`,
                  transition: 'transform 0.15s ease-out',
                }}
                className="max-w-full max-h-full flex items-center justify-center"
              >
                <img
                  src={decryptedBlobUrl}
                  alt={fileName}
                  onLoad={(e) => {
                    setImageDimensions({
                      width: e.currentTarget.naturalWidth,
                      height: e.currentTarget.naturalHeight,
                    });
                  }}
                  className="max-w-[85vw] max-h-[70vh] object-contain rounded-lg shadow-xl drop-shadow-2xl border border-zinc-200 dark:border-zinc-800"
                />
              </div>
            </div>
          ) : isPdf && decryptedBlobUrl ? (
            /* PDF Viewer */
            <div className="flex-1 w-full h-full p-2 sm:p-4">
              <object
                data={decryptedBlobUrl}
                type="application/pdf"
                className="w-full h-full rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-inner bg-zinc-900"
              >
                <div className="flex flex-col items-center justify-center h-full p-6 text-center text-zinc-400">
                  <FileText className="h-12 w-12 text-rose-500 mb-3" />
                  <p className="text-sm font-medium text-zinc-200 mb-2">
                    PDF direct preview requires an inline browser viewer.
                  </p>
                  <div className="flex gap-2">
                    <a
                      href={decryptedBlobUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-4 py-2 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold"
                    >
                      Open in New Tab
                    </a>
                    {onDownload && (
                      <button
                        type="button"
                        onClick={() => onDownload(file)}
                        className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-200 text-xs font-semibold"
                      >
                        Download PDF
                      </button>
                    )}
                  </div>
                </div>
              </object>
            </div>
          ) : isAudio && decryptedBlobUrl ? (
            /* Audio Player */
            <div className="flex-1 flex flex-col items-center justify-center p-8">
              <div className="w-full max-w-md bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xl text-center">
                <div className="h-20 w-20 mx-auto mb-4 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-500">
                  <Music className="h-10 w-10 animate-bounce" />
                </div>
                <h4 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 truncate mb-1">
                  {fileName}
                </h4>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono mb-6">
                  {formatBytes(file.size)} • {mime}
                </p>
                <audio
                  src={decryptedBlobUrl}
                  controls
                  autoPlay
                  className="w-full outline-none"
                />
              </div>
            </div>
          ) : isVideo && decryptedBlobUrl ? (
            /* Video Player */
            <div className="flex-1 flex items-center justify-center p-4 bg-zinc-950">
              <video
                src={decryptedBlobUrl}
                controls
                autoPlay
                className="max-w-full max-h-[72vh] rounded-xl shadow-2xl border border-zinc-800 bg-black"
              />
            </div>
          ) : isCodeOrText && decryptedText !== null ? (
            /* Text / Code / CSV Viewer */
            viewAsTable && csvParsed ? (
              <div className="flex-1 overflow-auto p-4">
                <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden bg-white dark:bg-zinc-900">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 font-semibold border-b border-zinc-200 dark:border-zinc-700">
                        {csvParsed.headers.map((h, idx) => (
                          <th key={idx} className="p-2.5 font-mono text-[11px] whitespace-nowrap">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                      {csvParsed.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="p-2.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {csvParsed.totalRows > 100 && (
                    <div className="p-3 text-center text-xs text-zinc-400 bg-zinc-50 dark:bg-zinc-950/40 border-t border-zinc-200 dark:border-zinc-800">
                      Showing first 100 of {csvParsed.totalRows} rows. Download full file to inspect all records.
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-auto flex font-mono text-xs bg-zinc-900 text-zinc-100">
                {/* Line Numbers */}
                <div className="select-none py-4 px-3 text-right text-zinc-500 bg-zinc-950/60 border-r border-zinc-800/80 shrink-0 font-mono text-[11px] leading-relaxed">
                  {textLines.map((_, i) => (
                    <div key={i}>{i + 1}</div>
                  ))}
                </div>

                {/* Text Content */}
                <div className="flex-1 p-4 overflow-x-auto">
                  <pre
                    className={`font-mono text-[12px] leading-relaxed ${
                      isWordWrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
                    }`}
                  >
                    {textLines.map((line, idx) => {
                      if (!searchQuery.trim()) {
                        return <div key={idx}>{line || '\n'}</div>;
                      }

                      // Highlight search matches safely
                      const query = searchQuery.toLowerCase();
                      const lower = line.toLowerCase();
                      if (!lower.includes(query)) {
                        return <div key={idx}>{line || '\n'}</div>;
                      }

                      const parts = [];
                      let start = 0;
                      let matchIdx = lower.indexOf(query, start);
                      while (matchIdx !== -1) {
                        parts.push(line.slice(start, matchIdx));
                        parts.push(
                          <mark
                            key={start}
                            className="bg-amber-500 text-zinc-950 font-semibold rounded px-0.5"
                          >
                            {line.slice(matchIdx, matchIdx + query.length)}
                          </mark>
                        );
                        start = matchIdx + query.length;
                        matchIdx = lower.indexOf(query, start);
                      }
                      parts.push(line.slice(start));

                      return <div key={idx}>{parts}</div>;
                    })}
                  </pre>
                </div>
              </div>
            )
          ) : (
            /* Binary Document / Unsupported Format Inspector */
            <div className="flex-1 overflow-auto p-6 flex flex-col items-center justify-center">
              <div className="w-full max-w-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-xl">
                <div className="flex items-center gap-4 mb-6 pb-6 border-b border-zinc-200 dark:border-zinc-800">
                  <div className="h-14 w-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-[#ffd439]">
                    <FileArchive className="h-7 w-7" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                      Decrypted Binary Stream
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Direct visual rendering for this format is not supported in-browser. File is fully decrypted and verified in client RAM.
                    </p>
                  </div>
                </div>

                {/* Hex Dump Inspector */}
                <div className="mb-6">
                  <div className="flex items-center justify-between text-xs font-mono text-zinc-500 mb-2">
                    <span className="flex items-center gap-1 font-semibold text-zinc-700 dark:text-zinc-300">
                      <Hash className="h-3 w-3" />
                      <span>Decrypted Hex Inspection (First 128 Bytes)</span>
                    </span>
                    <span>Offset: 0x0000</span>
                  </div>
                  <div className="p-3 bg-zinc-950 rounded-xl border border-zinc-800 font-mono text-[11px] text-zinc-300 overflow-x-auto leading-relaxed">
                    {hexDump.map((h, i) => (
                      <div key={i} className="flex gap-4">
                        <span className="text-amber-500/80">{h.offset}</span>
                        <span className="text-zinc-300">{h.hex}</span>
                        <span className="text-emerald-400/80 border-l border-zinc-800 pl-3">
                          {h.ascii}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Action CTA */}
                <div className="flex items-center justify-between pt-2">
                  <div className="text-xs text-zinc-500">
                    Size: <span className="font-mono text-zinc-700 dark:text-zinc-300">{formatBytes(file.size)}</span>
                  </div>
                  {onDownload && (
                    <button
                      type="button"
                      onClick={() => onDownload(file)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold transition-all shadow-md active:scale-95 cursor-pointer"
                    >
                      <Download className="h-4 w-4" />
                      <span>Download Decrypted Plaintext</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation Bar */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-2.5 border-t border-zinc-200 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-zinc-900/60 shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
          {/* File Index & Navigation */}
          <div className="flex items-center gap-2">
            {cleanFiles.length > 1 && (
              <>
                <button
                  type="button"
                  disabled={!hasPrev}
                  onClick={() => {
                    if (hasPrev) onNavigateFile(cleanFiles[currentIndex - 1]);
                  }}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                    hasPrev
                      ? 'border-zinc-300 dark:border-zinc-700 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
                      : 'border-transparent text-zinc-400 opacity-40 cursor-not-allowed'
                  }`}
                  title="Previous File (Left Arrow)"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Prev</span>
                </button>

                <span className="font-mono text-[11px] text-zinc-600 dark:text-zinc-300 px-1">
                  {currentIndex + 1} of {cleanFiles.length}
                </span>

                <button
                  type="button"
                  disabled={!hasNext}
                  onClick={() => {
                    if (hasNext) onNavigateFile(cleanFiles[currentIndex + 1]);
                  }}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                    hasNext
                      ? 'border-zinc-300 dark:border-zinc-700 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
                      : 'border-transparent text-zinc-400 opacity-40 cursor-not-allowed'
                  }`}
                  title="Next File (Right Arrow)"
                >
                  <span className="hidden sm:inline">Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>

          {/* Stats or shortcut hints */}
          <div className="flex items-center gap-4 text-[11px] font-mono">
            {textStats && (
              <span className="hidden md:inline text-zinc-400">
                {textStats.lines} lines • {textStats.words} words • {textStats.chars} chars
              </span>
            )}
            <span className="hidden sm:inline text-zinc-400 dark:text-zinc-500">
              Zero server egress • Instant RAM disposal
            </span>
          </div>

          {/* Close CTA */}
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded-lg bg-zinc-200/80 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-medium transition-colors cursor-pointer"
          >
            Close Viewer
          </button>
        </div>
      </div>
    </div>
  );
}
