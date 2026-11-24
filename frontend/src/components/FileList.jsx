/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Download,
  Trash2,
  Clock,
  CheckCircle2,
  FileText,
  FileCode,
  FileSpreadsheet,
  FileArchive,
  Image as ImageIcon,
  Eye,
  Loader2,
  ShieldAlert,
  Search,
  Calendar,
  ArrowUpDown,
  X,
  RotateCcw,
} from 'lucide-react';
import { useVault } from '../context/VaultContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { unwrapAndDecryptFile } from '../crypto/vaultCrypto.js';
import * as api from '../api/apiClient.js';
import FilePreviewModal from './FilePreviewModal.jsx';

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function getFileIcon(mimeType = '') {
  if (mimeType.startsWith('image/'))
    return <ImageIcon className="h-4 w-4 text-sky-500 dark:text-sky-400" />;
  if (mimeType.includes('pdf'))
    return <FileText className="h-4 w-4 text-rose-500 dark:text-rose-400" />;
  if (mimeType.includes('csv') || mimeType.includes('spreadsheet'))
    return <FileSpreadsheet className="h-4 w-4 text-emerald-500 dark:text-emerald-400" />;
  if (mimeType.includes('zip') || mimeType.includes('archive') || mimeType.includes('tar'))
    return <FileArchive className="h-4 w-4 text-amber-500 dark:text-amber-400" />;
  if (mimeType.includes('word') || mimeType.includes('officedocument'))
    return <FileText className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />;
  return <FileCode className="h-4 w-4 text-amber-600 dark:text-[#ffd439]" />;
}

export default function FileList({
  files = [],
  onDeleteFile,
  isLoading,
  onTriggerUpload,
}) {
  const { mvk, isVaultUnlocked, setIsLockModalOpen } = useVault();
  const { toast } = useToast();
  const [downloadingId, setDownloadingId] = useState(null);
  const [downloadError, setDownloadError] = useState('');
  const [previewFile, setPreviewFile] = useState(null);
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('ALL'); // 'ALL' | 'TODAY' | 'WEEK' | 'MONTH' | 'CUSTOM'
  const [customDate, setCustomDate] = useState('');
  const [sortBy, setSortBy] = useState('NEWEST'); // 'NEWEST' | 'OLDEST' | 'NAME_ASC' | 'SIZE_DESC'
  const [deletingId, setDeletingId] = useState(null);

  // Filter & Sort Logic
  const filteredFiles = useMemo(() => {
    const now = new Date();
    const isSameDay = (d1, d2) =>
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate();

    const result = files.filter((f) => {
      // 1. Status Filter
      if (activeFilter === 'CLEAN' && f.scanStatus !== 'CLEAN') return false;
      if (
        activeFilter === 'SCANNING' &&
        f.scanStatus !== 'PENDING' &&
        f.scanStatus !== 'SCANNING'
      )
        return false;
      if (activeFilter === 'QUARANTINED' && f.scanStatus !== 'QUARANTINED') return false;

      // 2. Date Filter
      const fileDate = new Date(f.createdAt);
      if (dateFilter === 'TODAY') {
        if (!isSameDay(fileDate, now)) return false;
      } else if (dateFilter === 'WEEK') {
        const diffDays = (now.getTime() - fileDate.getTime()) / (1000 * 60 * 60 * 24);
        if (diffDays > 7 || diffDays < 0) return false;
      } else if (dateFilter === 'MONTH') {
        const diffDays = (now.getTime() - fileDate.getTime()) / (1000 * 60 * 60 * 24);
        if (diffDays > 30 || diffDays < 0) return false;
      } else if (dateFilter === 'CUSTOM' && customDate) {
        const target = new Date(customDate + 'T00:00:00');
        if (!isSameDay(fileDate, target)) return false;
      }

      // 3. Search Query Filter (Matches Name, Date formatted, or raw ISO date)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const nameMatch = f.originalName?.toLowerCase().includes(q);
        const dateFormatted = new Date(f.createdAt)
          .toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })
          .toLowerCase();
        const dateIsoMatch = f.createdAt?.toLowerCase().includes(q);
        const mimeMatch = f.mimeType?.toLowerCase().includes(q);
        if (!nameMatch && !dateFormatted.includes(q) && !dateIsoMatch && !mimeMatch) {
          return false;
        }
      }

      return true;
    });

    // 4. Sorting
    result.sort((a, b) => {
      if (sortBy === 'NEWEST') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      if (sortBy === 'OLDEST') return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (sortBy === 'NAME_ASC') return (a.originalName || '').localeCompare(b.originalName || '');
      if (sortBy === 'SIZE_DESC') return (b.size || 0) - (a.size || 0);
      return 0;
    });

    return result;
  }, [files, activeFilter, dateFilter, customDate, searchQuery, sortBy]);

  const hasActiveFilters =
    activeFilter !== 'ALL' ||
    dateFilter !== 'ALL' ||
    Boolean(customDate) ||
    Boolean(searchQuery.trim()) ||
    sortBy !== 'NEWEST';

  const resetAllFilters = () => {
    setActiveFilter('ALL');
    setDateFilter('ALL');
    setCustomDate('');
    setSearchQuery('');
    setSortBy('NEWEST');
  };

  const handleOpenPreview = (file) => {
    if (!isVaultUnlocked || !mvk) {
      setIsLockModalOpen(true);
      return;
    }
    if (file.scanStatus !== 'CLEAN') {
      toast.info(`File is being verified in RAM (${file.scanStatus}). Preview will unlock once scan completes.`);
      return;
    }
    setPreviewFile(file);
  };

  const handleDownload = async (file) => {
    setDownloadError('');

    if (file.scanStatus !== 'CLEAN') {
      setDownloadError(`File is still being verified (${file.scanStatus}). Please wait.`);
      return;
    }

    if (!isVaultUnlocked || !mvk) {
      setIsLockModalOpen(true);
      return;
    }

    setDownloadingId(file._id);

    try {
      const {
        encryptedArrayBuffer,
        ivBase64,
        userEncryptedDEK,
        mimeType,
        originalName,
      } = await api.downloadEncryptedFile(file._id);

      if (!userEncryptedDEK || !ivBase64) {
        throw new Error('Cryptographic envelope headers missing from response.');
      }

      // Decrypt ciphertext using in-memory MVK
      const decryptedBuffer = await unwrapAndDecryptFile(
        encryptedArrayBuffer,
        ivBase64,
        userEncryptedDEK,
        mvk
      );

      // Trigger browser download
      const blob = new Blob([decryptedBuffer], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = originalName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success(`Decrypted & downloaded "${originalName}" successfully`);
    } catch (err) {
      console.error('Download error:', err);
      const errMsg = err.message || 'Decryption failed.';
      setDownloadError(errMsg);
      toast.error(errMsg);
    } finally {
      setDownloadingId(null);
    }
  };

  const renderStatus = (status) => {
    switch (status) {
      case 'PENDING':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs text-amber-600 dark:text-[#ffd439] font-medium">
            <Clock className="h-3 w-3" />
            <span>Queued</span>
          </span>
        );
      case 'SCANNING':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs text-amber-600 dark:text-[#ffd439] font-medium">
            <Loader2 className="h-3 w-3 animate-spin text-[#ffd439]" />
            <span>Verifying in RAM</span>
          </span>
        );
      case 'CLEAN':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Verified</span>
          </span>
        );
      case 'QUARANTINED':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400 font-medium">
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>Quarantined</span>
          </span>
        );
      default:
        return (
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 rounded-2xl overflow-hidden shadow-sm transition-colors duration-200">
      {/* Search & Filter Toolbar */}
      <div className="p-4 sm:p-5 border-b border-zinc-200 dark:border-zinc-800/80 space-y-3">
        {/* Row 1: Title, Status Tabs, and Search Input */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
              <span>Vault Files</span>
              <span className="text-xs font-mono text-zinc-400 dark:text-zinc-500 tabular-nums">
                ({filteredFiles.length} of {files.length})
              </span>
            </h3>

            <div className="h-4 w-[1px] bg-zinc-200 dark:border-zinc-800 hidden sm:block" />

            {/* Status Segmented Control */}
            <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-950 p-1 rounded-xl border border-zinc-200 dark:border-zinc-800">
              {[
                { id: 'ALL', label: 'All' },
                { id: 'CLEAN', label: 'Verified' },
                { id: 'SCANNING', label: 'Verifying' },
                { id: 'QUARANTINED', label: 'Blocked' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    activeFilter === tab.id
                      ? 'bg-zinc-900 dark:bg-[#ffd439] text-white dark:text-zinc-950 shadow-sm font-semibold'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Search Input with Clear Button */}
          <div className="relative w-full lg:w-72">
            <Search className="h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500 absolute left-3 top-3 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name or date..."
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-9 pr-8 py-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-[#ffd439] focus:ring-2 focus:ring-[#ffd439]/20 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 p-0.5 rounded cursor-pointer"
                title="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Date Filtering & Sort Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800/60 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {/* Date Range Selector */}
            <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
              <Calendar className="h-3.5 w-3.5 text-[#ffd439] shrink-0" />
              <span className="font-medium text-[11px] hidden sm:inline">Date:</span>
              <select
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value);
                  if (e.target.value !== 'CUSTOM') setCustomDate('');
                }}
                className="bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1 text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-[#ffd439] cursor-pointer"
              >
                <option value="ALL">All Dates</option>
                <option value="TODAY">Uploaded Today</option>
                <option value="WEEK">Past 7 Days</option>
                <option value="MONTH">Past 30 Days</option>
                <option value="CUSTOM">Specific Date...</option>
              </select>
            </div>

            {/* Custom Date Input if "CUSTOM" is active */}
            {dateFilter === 'CUSTOM' && (
              <div className="flex items-center gap-1 animate-fade-in">
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-0.5 text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-[#ffd439] cursor-pointer font-mono"
                />
              </div>
            )}

            {/* Sort Selector */}
            <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400 pl-1 sm:pl-3 sm:border-l border-zinc-200 dark:border-zinc-800">
              <ArrowUpDown className="h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500 shrink-0" />
              <span className="font-medium text-[11px] hidden sm:inline">Sort:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1 text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-[#ffd439] cursor-pointer"
              >
                <option value="NEWEST">Date (Newest First)</option>
                <option value="OLDEST">Date (Oldest First)</option>
                <option value="NAME_ASC">Name (A — Z)</option>
                <option value="SIZE_DESC">Size (Largest First)</option>
              </select>
            </div>
          </div>

          {/* Reset Filters Link */}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="flex items-center gap-1 text-[11px] text-amber-700 dark:text-[#ffd439] hover:underline font-medium transition-colors cursor-pointer ml-auto"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>
      </div>

      {downloadError && (
        <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-300 text-xs">
          {downloadError}
        </div>
      )}

      {/* Table Content */}
      {isLoading ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/75 dark:bg-zinc-950/60 text-zinc-500 dark:text-zinc-400 font-semibold text-[11px]">
                <th className="py-3 px-4 font-medium">Name</th>
                <th className="py-3 px-4 font-medium">Type</th>
                <th className="py-3 px-4 font-medium">Size</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Encrypted Date</th>
                <th className="py-3 px-4 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
              {[1, 2, 3, 4].map((i) => (
                <tr key={i} className="animate-pulse">
                  {/* Name Skeleton */}
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-xl bg-zinc-200 dark:bg-zinc-800 shrink-0" />
                      <div className="space-y-1.5 flex-1 min-w-0 max-w-[200px]">
                        <div className="h-3.5 bg-zinc-200 dark:bg-zinc-800 rounded-md w-3/4" />
                        <div className="h-2.5 bg-zinc-100 dark:bg-zinc-800/60 rounded-md w-1/2" />
                      </div>
                    </div>
                  </td>

                  {/* MIME Skeleton */}
                  <td className="py-3.5 px-4">
                    <div className="h-3 bg-zinc-200 dark:bg-zinc-800 rounded-md w-24" />
                  </td>

                  {/* Size Skeleton */}
                  <td className="py-3.5 px-4">
                    <div className="h-3 bg-zinc-200 dark:bg-zinc-800 rounded-md w-16" />
                  </td>

                  {/* Status Skeleton */}
                  <td className="py-3.5 px-4">
                    <div className="h-5 bg-zinc-200 dark:bg-zinc-800 rounded-md w-20" />
                  </td>

                  {/* Date Skeleton */}
                  <td className="py-3.5 px-4">
                    <div className="h-3 bg-zinc-200 dark:bg-zinc-800 rounded-md w-24" />
                  </td>

                  {/* Actions Skeleton */}
                  <td className="py-3.5 px-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <div className="h-8 w-32 bg-zinc-200 dark:bg-zinc-800 rounded-lg" />
                      <div className="h-8 w-8 bg-zinc-200 dark:bg-zinc-800 rounded-lg" />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : filteredFiles.length === 0 ? (
        <div className="text-center py-16 px-4">
          <div className="h-12 w-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-400 dark:text-zinc-500 mx-auto flex items-center justify-center mb-3">
            <FileText className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            {hasActiveFilters ? 'No matching files found' : 'No files found in vault'}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm mx-auto">
            {hasActiveFilters
              ? 'Try modifying your search term, date range, or status filters.'
              : 'Drag & drop documents above to store them securely.'}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={resetAllFilters}
              className="mt-4 px-3.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-[#ffd439] border border-amber-200 dark:border-amber-500/30 text-xs font-medium hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors cursor-pointer"
            >
              Clear All Filters
            </button>
          ) : (
            onTriggerUpload && (
              <button
                type="button"
                onClick={onTriggerUpload}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-[#ffd439] dark:hover:bg-[#f59e0b] text-white dark:text-zinc-950 text-xs font-semibold transition-all shadow-sm hover:shadow cursor-pointer"
              >
                <span>Select Files to Encrypt</span>
              </button>
            )
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/75 dark:bg-zinc-950/60 text-zinc-500 dark:text-zinc-400 font-semibold text-[11px]">
                <th className="py-3 px-4 font-medium">Name</th>
                <th className="py-3 px-4 font-medium">Type</th>
                <th className="py-3 px-4 font-medium">Size</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Encrypted Date</th>
                <th className="py-3 px-4 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
              {filteredFiles.map((file) => {
                const isClean = file.scanStatus === 'CLEAN';
                const isDownloading = downloadingId === file._id;
                const isConfirmingDelete = deletingId === file._id;

                return (
                  <tr
                    key={file._id}
                    className="hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40 transition-colors"
                  >
                    {/* Name */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => isClean && handleOpenPreview(file)}
                          disabled={!isClean}
                          className={`h-8 w-8 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0 transition-transform ${
                            isClean
                              ? 'cursor-pointer hover:scale-105 hover:border-amber-400'
                              : 'cursor-default opacity-60'
                          }`}
                          title={isClean ? 'Click to preview document' : 'Verifying in RAM'}
                        >
                          {getFileIcon(file.mimeType)}
                        </button>
                        <div className="truncate">
                          <button
                            type="button"
                            onClick={() => isClean && handleOpenPreview(file)}
                            disabled={!isClean}
                            className={`text-left font-medium truncate max-w-xs sm:max-w-sm block transition-colors ${
                              isClean
                                ? 'text-zinc-900 dark:text-zinc-100 hover:text-amber-600 dark:hover:text-[#ffd439] cursor-pointer'
                                : 'text-zinc-400 dark:text-zinc-500 cursor-default'
                            }`}
                            title={isClean ? `Preview ${file.originalName}` : 'File is being verified'}
                          >
                            {file.originalName}
                          </button>
                          <p className="text-[10px] text-zinc-400 dark:text-zinc-500 font-mono">
                            {file._id?.slice(0, 16)}...
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* MIME */}
                    <td className="py-3.5 px-4 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {file.mimeType}
                    </td>

                    {/* Size */}
                    <td className="py-3.5 px-4 font-mono text-[11px] tabular-nums text-zinc-700 dark:text-zinc-300">
                      {formatBytes(file.size)}
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4">{renderStatus(file.scanStatus)}</td>

                    {/* Date */}
                    <td className="py-3.5 px-4 text-zinc-500 dark:text-zinc-400 text-[11px] whitespace-nowrap font-mono">
                      {new Date(file.createdAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Preview Button */}
                        <button
                          type="button"
                          onClick={() => handleOpenPreview(file)}
                          disabled={!isClean}
                          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                            isClean
                              ? 'bg-zinc-100 hover:bg-amber-100/70 dark:bg-zinc-900 dark:hover:bg-amber-950/40 text-zinc-800 dark:text-zinc-200 hover:text-amber-700 dark:hover:text-[#ffd439] border border-zinc-200 dark:border-zinc-800 hover:border-amber-400/50 active:scale-[0.98]'
                              : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-400 border border-zinc-200 dark:border-zinc-800 cursor-not-allowed opacity-50'
                          }`}
                          title={isClean ? 'Preview decrypted document or image without downloading' : 'File is being verified'}
                        >
                          <Eye className="h-3.5 w-3.5 text-amber-600 dark:text-[#ffd439]" />
                          <span>Preview</span>
                        </button>

                        {/* Download Button */}
                        <button
                          type="button"
                          onClick={() => handleDownload(file)}
                          disabled={!isClean || isDownloading}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                            isClean
                              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-[#ffd439] border border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-900/50 active:scale-[0.98]'
                              : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-400 border border-zinc-200 dark:border-zinc-800 cursor-not-allowed opacity-50'
                          }`}
                          title={isClean ? 'Decrypt and download file' : 'File is being verified'}
                        >
                          {isDownloading ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#ffd439]" />
                              <span>Decrypting...</span>
                            </>
                          ) : (
                            <>
                              <Download className="h-3.5 w-3.5" />
                              <span>Decrypt & Download</span>
                            </>
                          )}
                        </button>

                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-1 animate-fade-in">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteFile(file._id);
                                setDeletingId(null);
                              }}
                              className="px-2 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-medium transition-colors cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingId(null)}
                              className="px-2 py-1 rounded-md bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-[11px] hover:bg-zinc-300 transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDeletingId(file._id)}
                            className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                            title="Delete file"
                            aria-label={`Delete ${file.originalName}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Client-Side Secure Previewer Modal */}
      <FilePreviewModal
        isOpen={Boolean(previewFile)}
        file={previewFile}
        files={filteredFiles.length > 0 ? filteredFiles : files}
        onClose={() => setPreviewFile(null)}
        onDownload={handleDownload}
        onNavigateFile={(next) => setPreviewFile(next)}
      />
    </div>
  );
}
