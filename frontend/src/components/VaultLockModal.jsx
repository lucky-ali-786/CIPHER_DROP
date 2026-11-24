/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Lock, KeyRound, AlertCircle, Loader2, LogOut } from 'lucide-react';
import { useVault } from '../context/VaultContext.jsx';

export default function VaultLockModal({ onNavigateToRecovery }) {
  const { user, isLockModalOpen, unlockVaultWithPassword, logout } = useVault();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isLockModalOpen || !user) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password) {
      setError('Please enter your Master Password.');
      return;
    }

    setError('');
    setIsSubmitting(true);

    try {
      const res = await unlockVaultWithPassword(password);
      if (!res.success) {
        setError(res.error || 'Incorrect Master Password.');
      } else {
        setPassword('');
      }
    } catch (err) {
      setError(err.message || 'Failed to unlock vault.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/70 dark:bg-black/85 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 rounded-2xl max-w-sm w-full p-6 shadow-2xl relative">
        <div className="flex items-center gap-3 mb-4">
          <div className="h-10 w-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center text-amber-900 dark:text-[#ffd439] shrink-0">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
              Vault Locked
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Enter master password to resume access
            </p>
          </div>
        </div>

        <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 mb-4 text-xs">
          <span className="text-zinc-400 dark:text-zinc-500">Account: </span>
          <span className="font-medium text-zinc-800 dark:text-zinc-200">{user.email}</span>
        </div>

        {error && (
          <div className="flex items-start gap-2 p-3 mb-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-300 text-xs">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-500 dark:text-rose-400 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              htmlFor="unlock-password"
            >
              Master Password
            </label>
            <input
              id="unlock-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-[#ffd439] focus:ring-2 focus:ring-[#ffd439]/20 font-mono transition-all"
              autoFocus
              required
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-[#ffd439] dark:hover:bg-[#f59e0b] active:scale-[0.99] text-white dark:text-zinc-950 font-semibold text-xs tracking-wide transition-all cursor-pointer disabled:opacity-50 shadow-sm"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#ffd439] dark:text-zinc-950" />
                <span>Unlocking Vault...</span>
              </>
            ) : (
              <>
                <KeyRound className="h-3.5 w-3.5" />
                <span>Unlock Vault</span>
              </>
            )}
          </button>
        </form>

        <div className="mt-4 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={onNavigateToRecovery}
            className="text-amber-700 dark:text-[#ffd439] hover:underline font-medium cursor-pointer"
          >
            Use Recovery Kit
          </button>
          <button
            type="button"
            onClick={logout}
            className="flex items-center gap-1 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
          >
            <LogOut className="h-3 w-3" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
