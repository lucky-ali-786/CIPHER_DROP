/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { RefreshCw, X, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { useVault } from '../context/VaultContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function PasswordRotationModal({ isOpen, onClose }) {
  const { rotateVaultPassword } = useVault();
  const { toast } = useToast();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isRotating, setIsRotating] = useState(false);

  if (!isOpen) return null;

  const handleRotate = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!currentPassword) {
      setError('Please provide your current Master Password.');
      return;
    }

    if (newPassword.length < 8) {
      setError('New Master Password must be at least 8 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    if (newPassword === currentPassword) {
      setError('New password must differ from current password.');
      return;
    }

    setIsRotating(true);
    try {
      await rotateVaultPassword(currentPassword, newPassword);
      setSuccess('Master password updated successfully.');
      toast.success('Master password rotated & keys re-wrapped successfully');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err) {
      setError(err.message || 'Password update failed.');
    } finally {
      setIsRotating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/70 dark:bg-black/85 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 rounded-2xl max-w-sm w-full p-6 shadow-2xl relative">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center text-amber-900 dark:text-[#ffd439]">
              <RefreshCw className="h-4 w-4" />
            </div>
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
              Rotate Master Password
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-white transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 mb-4 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Updates your vault encryption password securely without altering your stored documents.
        </div>

        {error && (
          <div className="flex items-start gap-2 p-3 mb-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-300 text-xs">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-500 dark:text-rose-400 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-start gap-2 p-3 mb-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-xs">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500 dark:text-emerald-400 mt-0.5" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleRotate} className="space-y-3.5">
          <div>
            <label
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
              htmlFor="current-pass"
            >
              Current Master Password
            </label>
            <input
              id="current-pass"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-[#ffd439] focus:ring-2 focus:ring-[#ffd439]/20 font-mono"
              required
            />
          </div>

          <div>
            <label
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
              htmlFor="new-pass"
            >
              New Master Password
            </label>
            <input
              id="new-pass"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-[#ffd439] focus:ring-2 focus:ring-[#ffd439]/20 font-mono"
              required
            />
          </div>

          <div>
            <label
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
              htmlFor="confirm-new-pass"
            >
              Confirm New Master Password
            </label>
            <input
              id="confirm-new-pass"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-[#ffd439] focus:ring-2 focus:ring-[#ffd439]/20 font-mono"
              required
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isRotating}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-[#ffd439] dark:hover:bg-[#f59e0b] active:scale-[0.99] text-white dark:text-zinc-950 text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 shadow-sm"
            >
              {isRotating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#ffd439] dark:text-zinc-950" />
                  <span>Updating...</span>
                </>
              ) : (
                <span>Update Password</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
