/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ShieldCheck,
  HardDrive,
  FileText,
  Activity,
  RefreshCw,
  Lock,
  Unlock,
  UploadCloud,
  Shield,
  Sparkles,
} from 'lucide-react';
import { useVault } from '../context/VaultContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import FileUploader from '../components/FileUploader.jsx';
import FileList from '../components/FileList.jsx';
import * as api from '../api/apiClient.js';

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export default function DashboardScreen({ onFilesUpdated }) {
  const { user, isVaultUnlocked, setIsLockModalOpen } = useVault();
  const { toast } = useToast();
  const [files, setFiles] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isVaultDragOver, setIsVaultDragOver] = useState(false);
  const fileUploaderRef = useRef(null);
  const dragCounterRef = useRef(0);
  const pollTimerRef = useRef(null);

  const onFilesUpdatedRef = useRef(onFilesUpdated);
  useEffect(() => {
    onFilesUpdatedRef.current = onFilesUpdated;
  }, [onFilesUpdated]);

  const fetchFiles = useCallback(async (showIndicator = false) => {
    if (showIndicator) setIsRefreshing(true);
    try {
      const fetched = await api.getUserFiles();
      setFiles(fetched);
      if (onFilesUpdatedRef.current) {
        onFilesUpdatedRef.current(fetched);
      }
    } catch (err) {
      console.error('Failed to fetch files:', err);
    } finally {
      setIsLoading(false);
      if (showIndicator) setIsRefreshing(false);
    }
  }, []);

  // Initial Fetch
  useEffect(() => {
    if (isVaultUnlocked) {
      fetchFiles();
    }
  }, [fetchFiles, isVaultUnlocked]);

  // Auto-poll while any file is in PENDING or SCANNING state
  useEffect(() => {
    const hasActiveScans = files.some(
      (f) => f.scanStatus === 'PENDING' || f.scanStatus === 'SCANNING'
    );

    if (hasActiveScans && isVaultUnlocked) {
      pollTimerRef.current = setTimeout(() => {
        fetchFiles();
      }, 3000);
    }

    return () => {
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    };
  }, [files, fetchFiles, isVaultUnlocked]);

  // Window-level drag event listener to prevent browser default file-open behavior
  useEffect(() => {
    const preventDefaults = (e) => {
      e.preventDefault();
    };

    window.addEventListener('dragover', preventDefaults);
    window.addEventListener('drop', preventDefaults);

    return () => {
      window.removeEventListener('dragover', preventDefaults);
      window.removeEventListener('drop', preventDefaults);
    };
  }, []);

  // Vault-wide Drag & Drop handlers
  const handleVaultDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;

    if (e.dataTransfer.types && Array.from(e.dataTransfer.types).includes('Files')) {
      setIsVaultDragOver(true);
    }
  };

  const handleVaultDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    if (!isVaultDragOver) {
      setIsVaultDragOver(true);
    }
  };

  const handleVaultDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsVaultDragOver(false);
    }
  };

  const handleVaultDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsVaultDragOver(false);

    if (!isVaultUnlocked) {
      setIsLockModalOpen(true);
      return;
    }

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      if (fileUploaderRef.current) {
        fileUploaderRef.current.uploadFiles(e.dataTransfer.files);
      }
    }
  };

  const handleUploadComplete = () => {
    fetchFiles();
  };

  const handleDeleteFile = async (fileId) => {
    try {
      await api.deleteUserFile(fileId);
      setFiles((prev) => prev.filter((f) => f.id !== fileId && f._id !== fileId));
      toast.success('Document deleted from vault');
    } catch (err) {
      console.error('Failed to delete file:', err);
      toast.error('Failed to delete file');
    }
  };

  const totalBytes = files.reduce((acc, f) => acc + (f.size || 0), 0);
  const cleanCount = files.filter((f) => f.scanStatus === 'CLEAN').length;
  const scanningCount = files.filter(
    (f) => f.scanStatus === 'PENDING' || f.scanStatus === 'SCANNING'
  ).length;

  return (
    <div
      id="vault"
      onDragEnter={handleVaultDragEnter}
      onDragOver={handleVaultDragOver}
      onDragLeave={handleVaultDragLeave}
      onDrop={handleVaultDrop}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 animate-fade-in relative min-h-[calc(100vh-80px)]"
    >
      {/* Vault-Wide Drop Zone Visual Overlay */}
      {isVaultDragOver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-zinc-950/75 dark:bg-black/85 backdrop-blur-md animate-fade-in pointer-events-none">
          <div className="max-w-md w-full bg-white dark:bg-[#121215] border-2 border-dashed border-[#ffd439] rounded-3xl p-8 text-center shadow-2xl space-y-4 animate-scale-in ring-4 ring-[#ffd439]/20">
            <div className="h-16 w-16 rounded-2xl bg-[#ffd439] text-zinc-950 mx-auto flex items-center justify-center shadow-lg shadow-[#ffd439]/30 animate-bounce-drop">
              <UploadCloud className="h-8 w-8" />
            </div>

            <div>
              <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
                Drop Files into Encrypted Vault
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-xs mx-auto">
                Release anywhere to begin automatic zero-knowledge client-side encryption
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
              {['PDF', 'ZIP', 'TXT', 'CSV', 'DOC', 'DOCX'].map((fmt) => (
                <span
                  key={fmt}
                  className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono font-medium text-zinc-700 dark:text-zinc-300"
                >
                  {fmt}
                </span>
              ))}
            </div>

            <div className="flex items-center justify-center gap-2 text-[11px] text-zinc-400 dark:text-zinc-500 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <Shield className="h-3.5 w-3.5 text-emerald-500" />
              <span>Max file size: 100MB per file</span>
            </div>
          </div>
        </div>
      )}

      {/* Vault Workspace Header Banner with Official Brand Shield Emblem */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 mb-8 pb-6 border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="flex items-start gap-4">
          <div className="relative h-12 w-12 sm:h-14 sm:w-14 rounded-2xl bg-zinc-900 dark:bg-zinc-900 p-1.5 border border-amber-500/40 shadow-xl shadow-amber-500/10 flex items-center justify-center shrink-0">
            <img
              src="/assets/aistudio/image_0293333b.png"
              alt="CipherDrop Brand Shield"
              className="h-full w-full object-contain"
            />
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                Authenticated Session
              </span>
              <span className="text-xs text-zinc-400 dark:text-zinc-500">•</span>
              <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400 truncate max-w-[240px]">
                {user?.email}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Zero-Knowledge Document Vault
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              Files are encrypted client-side with AES-256-GCM before transport. Plaintext never touches the server.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => fetchFiles(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white text-xs font-medium shadow-sm transition-colors cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-amber-500' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => fileUploaderRef.current?.openFilePicker()}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold shadow-md shadow-amber-500/20 transition-all cursor-pointer"
          >
            <UploadCloud className="h-4 w-4" />
            <span>Upload Document</span>
          </button>
        </div>
      </div>

      {/* Metric Cards Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-8">
        {isLoading ? (
          [1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-4 shadow-sm animate-pulse space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <div className="h-3 bg-zinc-200 dark:bg-zinc-800 rounded w-20" />
                <div className="h-4 w-4 bg-zinc-200 dark:bg-zinc-800 rounded" />
              </div>
              <div className="h-7 bg-zinc-200 dark:bg-zinc-800 rounded w-16" />
              <div className="h-2.5 bg-zinc-100 dark:bg-zinc-800/60 rounded w-24" />
            </div>
          ))
        ) : (
          <>
            {/* Total Files */}
            <div className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-4 shadow-sm transition-all hover:border-zinc-300 dark:hover:border-zinc-700">
              <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 text-xs mb-1.5">
                <span className="font-medium">Stored Files</span>
                <FileText className="h-4 w-4 text-zinc-400 dark:text-zinc-500" />
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-50">
                {files.length}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Encrypted items
              </div>
            </div>

            {/* Total Storage */}
            <div className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-4 shadow-sm transition-all hover:border-zinc-300 dark:hover:border-zinc-700">
              <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 text-xs mb-1.5">
                <span className="font-medium">Total Storage</span>
                <HardDrive className="h-4 w-4 text-zinc-400 dark:text-zinc-500" />
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-50">
                {formatBytes(totalBytes)}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Total encrypted size
              </div>
            </div>

            {/* Security & Integrity Status */}
            <div className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-4 shadow-sm transition-all hover:border-zinc-300 dark:hover:border-zinc-700">
              <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 text-xs mb-1.5">
                <span className="font-medium">Verified Status</span>
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                  {cleanCount}
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">ready</span>
                {scanningCount > 0 && (
                  <span className="text-xs font-mono font-medium text-amber-600 dark:text-[#ffd439]">
                    ({scanningCount} in pipe)
                  </span>
                )}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                {scanningCount > 0 ? 'Verifying items in RAM...' : 'All files verified'}
              </div>
            </div>

            {/* Vault Status Card */}
            <div className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-4 shadow-sm transition-all hover:border-zinc-300 dark:hover:border-zinc-700">
              <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 text-xs mb-1.5">
                <span className="font-medium">Vault State</span>
                <button
                  type="button"
                  onClick={() => fetchFiles(true)}
                  className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors cursor-pointer p-0.5 rounded"
                  title="Refresh files"
                  aria-label="Refresh files"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-[#ffd439]' : ''}`}
                  />
                </button>
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    isVaultUnlocked ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                <span
                  className={`text-base font-bold ${
                    isVaultUnlocked
                      ? 'text-zinc-900 dark:text-zinc-50'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {isVaultUnlocked ? 'Vault Unlocked' : 'Vault Locked'}
                </span>
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                {isVaultUnlocked ? 'Protected session active' : 'Master key required'}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Upload Zone */}
      <div className="mb-8">
        <FileUploader
          ref={fileUploaderRef}
          onUploadComplete={handleUploadComplete}
          isLoading={isLoading}
        />
      </div>

      {/* Document Records */}
      <FileList
        files={files}
        onDeleteFile={handleDeleteFile}
        isLoading={isLoading}
        onTriggerUpload={() => fileUploaderRef.current?.openFilePicker()}
      />
    </div>
  );
}
