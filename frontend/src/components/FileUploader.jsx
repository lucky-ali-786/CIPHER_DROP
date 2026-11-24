/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useImperativeHandle, forwardRef, useCallback } from 'react';
import {
  UploadCloud,
  AlertTriangle,
  Loader2,
  FileUp,
  CheckCircle2,
  FileCheck,
  Shield,
  Layers,
  X,
} from 'lucide-react';
import { useVault } from '../context/VaultContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { encryptAndDualWrapFile, importWorkerPublicKey } from '../crypto/vaultCrypto.js';
import * as api from '../api/apiClient.js';

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/zip',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/csv',
];

const MAX_FILE_SIZE = 104857600; // 100MB

function resolveMimeType(file) {
  let mimeType = file.type;
  if (!mimeType) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext === 'txt') mimeType = 'text/plain';
    else if (ext === 'csv') mimeType = 'text/csv';
    else if (ext === 'pdf') mimeType = 'application/pdf';
    else if (ext === 'zip') mimeType = 'application/zip';
    else if (ext === 'doc') mimeType = 'application/msword';
    else if (ext === 'docx')
      mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  return mimeType;
}

const FileUploader = forwardRef(function FileUploader(
  { onUploadComplete, isLoading = false },
  ref
) {
  const { mvk, isVaultUnlocked, setIsLockModalOpen } = useVault();
  const { toast } = useToast();
  const [isDragging, setIsDragging] = useState(false);
  const dragCounterRef = useRef(0);

  // Queue state for multi-file and single-file uploads
  const [queueStatus, setQueueStatus] = useState(null); // { active: boolean, currentIdx: number, total: number, fileName: string, stage: string, stageProgress: number }
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const successTimeoutRef = useRef(null);
  const fileInputRef = useRef(null);

  // Single file process helper
  const encryptAndUploadSingleFile = async (file, onProgressUpdate) => {
    if (file.size > MAX_FILE_SIZE) {
      throw new Error(`"${file.name}" exceeds 100MB limit (${(file.size / (1024 * 1024)).toFixed(1)}MB).`);
    }

    const mimeType = resolveMimeType(file);
    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
      throw new Error(
        `"${file.name}" has unsupported format (${mimeType || 'unknown'}). Allowed: PDF, ZIP, TXT, CSV, DOC, DOCX.`
      );
    }

    // Phase 1: Client encryption
    onProgressUpdate('encrypting', 25);
    const arrayBuffer = await file.arrayBuffer();

    // Retrieve worker public key
    const workerPublicKeyPem = await api.getWorkerPublicKey();
    if (!workerPublicKeyPem) {
      throw new Error('Failed to retrieve vault scanner key.');
    }
    const workerRsaKey = await importWorkerPublicKey(workerPublicKeyPem);

    // Phase 2: Key protection
    onProgressUpdate('securing', 60);
    const {
      encryptedArrayBuffer,
      ivBase64,
      userEncryptedDEK,
      workerEncryptedDEK,
    } = await encryptAndDualWrapFile(arrayBuffer, mvk, workerRsaKey);

    // Phase 3: Secure upload
    onProgressUpdate('uploading', 90);
    const uploadedDoc = await api.uploadEncryptedFile(encryptedArrayBuffer, {
      originalName: file.name,
      mimeType,
      size: file.size,
      ivBase64,
      userEncryptedDEK,
      workerEncryptedDEK,
    });

    onProgressUpdate('done', 100);
    return uploadedDoc;
  };

  // Process a batch or single file
  const processFiles = useCallback(
    async (fileListOrArray) => {
      if (!isVaultUnlocked) {
        setIsLockModalOpen(true);
        return;
      }

      setErrorMessage('');
      setSuccessMessage('');
      if (successTimeoutRef.current) clearTimeout(successTimeoutRef.current);

      const files = Array.from(fileListOrArray);
      if (files.length === 0) return;

      const totalFiles = files.length;
      let successfulCount = 0;
      const errors = [];

      for (let i = 0; i < totalFiles; i++) {
        const file = files[i];
        setQueueStatus({
          active: true,
          currentIdx: i + 1,
          total: totalFiles,
          fileName: file.name,
          stage: 'encrypting',
          stageProgress: 20,
        });

        try {
          await encryptAndUploadSingleFile(file, (stage, progress) => {
            setQueueStatus((prev) =>
              prev ? { ...prev, stage, stageProgress: progress } : null
            );
          });
          successfulCount++;
        } catch (err) {
          console.error(`Upload error for ${file.name}:`, err);
          errors.push(err.message || `Failed to upload "${file.name}"`);
        }
      }

      setQueueStatus(null);

      if (successfulCount > 0) {
        if (onUploadComplete) {
          onUploadComplete();
        }
        const msg =
          totalFiles === 1
            ? `File successfully encrypted and stored.`
            : `Batch complete: ${successfulCount} of ${totalFiles} files encrypted & stored.`;
        setSuccessMessage(msg);

        const toastMsg =
          totalFiles === 1
            ? `Encrypted & uploaded "${files[0].name}" successfully`
            : `Batch uploaded: ${successfulCount} files encrypted & stored`;
        toast.success(toastMsg);

        successTimeoutRef.current = setTimeout(() => {
          setSuccessMessage('');
        }, 5000);
      }

      if (errors.length > 0) {
        setErrorMessage(errors.join(' | '));
        toast.error(errors[0]);
      }
    },
    [isVaultUnlocked, mvk, onUploadComplete, setIsLockModalOpen]
  );

  // Imperative handle so parent can trigger file picker or process incoming dropped files
  useImperativeHandle(ref, () => ({
    uploadFiles(files) {
      processFiles(files);
    },
    openFilePicker() {
      if (!isVaultUnlocked) {
        setIsLockModalOpen(true);
        return;
      }
      fileInputRef.current?.click();
    },
  }));

  // Direct drop onto uploader card
  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDragging(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      processFiles(e.target.files);
      e.target.value = '';
    }
  };

  if (isLoading) {
    return (
      <div className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-5 sm:p-6 shadow-sm animate-pulse transition-colors duration-200">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="space-y-1.5">
            <div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded-md w-36" />
            <div className="h-3 bg-zinc-100 dark:bg-zinc-800/60 rounded-md w-56" />
          </div>
          <div className="h-3 bg-zinc-100 dark:bg-zinc-800/60 rounded-md w-16" />
        </div>
        <div className="border-2 border-dashed border-zinc-200 dark:border-zinc-800/80 rounded-xl p-8 flex flex-col items-center justify-center space-y-3 bg-zinc-50 dark:bg-zinc-950/20">
          <div className="h-11 w-11 rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded-md w-52" />
          <div className="h-3 bg-zinc-100 dark:bg-zinc-800/60 rounded-md w-36" />
        </div>
      </div>
    );
  }

  const isUploading = !!queueStatus?.active;

  return (
    <div className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-5 sm:p-6 shadow-sm transition-colors duration-200 relative">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
            <UploadCloud className="h-4.5 w-4.5 text-zinc-900 dark:text-[#ffd439]" />
            <span>Upload to Vault</span>
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Drag files directly into the vault or drop them below for instant client-side encryption
          </p>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-xs text-zinc-400 dark:text-zinc-500">
          <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[11px] font-mono">
            Max 100MB
          </span>
        </div>
      </div>

      {/* Drag & Drop Surface */}
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !isUploading && fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer relative overflow-hidden ${
          isDragging
            ? 'border-[#ffd439] bg-amber-500/10 dark:bg-[#ffd439]/10 ring-4 ring-[#ffd439]/20 scale-[0.995] shadow-md'
            : isUploading
            ? 'border-amber-400/80 dark:border-[#ffd439]/60 bg-zinc-50/70 dark:bg-zinc-950/40 cursor-default'
            : 'border-zinc-200 dark:border-zinc-800 hover:border-[#ffd439] dark:hover:border-[#ffd439] bg-zinc-50/60 dark:bg-zinc-900/30 hover:bg-zinc-100/50 dark:hover:bg-zinc-900/60'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          multiple
          onChange={handleFileChange}
          accept=".pdf,.zip,.txt,.csv,.doc,.docx"
        />

        {isUploading ? (
          <div className="max-w-md mx-auto space-y-3.5 py-1 animate-fade-in text-center">
            <div className="flex items-center justify-center gap-2 text-amber-600 dark:text-[#ffd439] font-semibold text-xs tracking-wide">
              <Loader2 className="h-4 w-4 animate-spin shrink-0 text-[#ffd439]" />
              <span>
                {queueStatus.total > 1 && (
                  <span className="font-mono mr-1.5 px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-[#ffd439]">
                    {queueStatus.currentIdx} of {queueStatus.total}
                  </span>
                )}
                {queueStatus.stage === 'encrypting' && 'Encrypting file on your device...'}
                {queueStatus.stage === 'securing' && 'Securing encryption keys...'}
                {queueStatus.stage === 'uploading' && 'Uploading encrypted file...'}
                {queueStatus.stage === 'done' && 'Finalizing...'}
              </span>
            </div>

            <div className="flex items-center justify-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 font-mono">
              <Shield className="h-3.5 w-3.5 text-[#ffd439] shrink-0" />
              <span className="truncate max-w-xs">{queueStatus.fileName}</span>
            </div>

            {/* Progress Bar */}
            <div className="w-full bg-zinc-200 dark:bg-zinc-800 rounded-full h-2 overflow-hidden shadow-inner">
              <div
                className="bg-[#ffd439] h-2 rounded-full transition-all duration-300 ease-out"
                style={{ width: `${queueStatus.stageProgress}%` }}
              />
            </div>

            <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
              Zero-knowledge client-side encryption in progress
            </p>
          </div>
        ) : isDragging ? (
          <div className="space-y-3 py-2 animate-scale-in">
            <div className="h-12 w-12 rounded-2xl bg-[#ffd439] text-zinc-950 mx-auto flex items-center justify-center shadow-lg shadow-[#ffd439]/25 animate-bounce-drop">
              <UploadCloud className="h-6 w-6" />
            </div>

            <div>
              <p className="text-sm font-bold text-amber-700 dark:text-[#ffd439]">
                Drop files here to encrypt & store
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Zero-knowledge dual-wrapping starts immediately
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="h-11 w-11 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-[#ffd439] mx-auto flex items-center justify-center shadow-sm transition-transform duration-200 group-hover:scale-105">
              <FileUp className="h-5 w-5" />
            </div>

            <div>
              <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                Click to browse or drag & drop files here
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                You can also drop files anywhere directly across the vault area
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
              {['PDF', 'ZIP', 'TXT', 'CSV', 'DOC', 'DOCX'].map((fmt) => (
                <span
                  key={fmt}
                  className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800/80 text-[10px] font-mono text-zinc-500 dark:text-zinc-400"
                >
                  {fmt}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Success Notification */}
      {successMessage && (
        <div className="mt-3.5 flex items-center justify-between gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-xs animate-fade-in">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="font-medium truncate">{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage('')}
            className="text-emerald-600 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-200 p-0.5 rounded cursor-pointer"
            aria-label="Dismiss success message"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Error Message */}
      {errorMessage && (
        <div className="mt-3.5 flex items-center justify-between gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-300 text-xs animate-fade-in">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
            <span className="truncate">{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage('')}
            className="text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-200 p-0.5 rounded cursor-pointer"
            aria-label="Dismiss error message"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
});

export default FileUploader;
