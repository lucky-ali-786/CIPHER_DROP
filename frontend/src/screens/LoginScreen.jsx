/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  KeyRound,
  ArrowRight,
  AlertCircle,
  Loader2,
  Lock,
  ShieldCheck,
  UserPlus,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import { useVault } from '../context/VaultContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function LoginScreen({
  onNavigateRegister,
  onNavigateRecover,
  initialEmail = '',
}) {
  const { login } = useVault();
  const { toast } = useToast();

  const [email, setEmail] = useState(initialEmail || '');
  const [password, setPassword] = useState('');
  const [errorDetails, setErrorDetails] = useState(null); // { type, message, email }
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    if (initialEmail) {
      setEmail(initialEmail);
    }
  }, [initialEmail]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorDetails(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorDetails({
        type: 'VALIDATION',
        message: 'Please provide both your account email and master password.',
      });
      return;
    }

    setIsSubmitting(true);
    setStatusMessage('Verifying vault credentials...');

    try {
      setTimeout(() => {
        setStatusMessage('Deriving encryption keys & unwrap...');
      }, 250);

      await login(cleanEmail, password);
      toast.success(`Signed in successfully as ${cleanEmail}`);
    } catch (err) {
      console.error('Login error:', err);

      const isNotFound =
        err.code === 'USER_NOT_FOUND' ||
        (err.message && err.message.toLowerCase().includes('not found')) ||
        (err.message && err.message.toLowerCase().includes('no account'));

      const isInvalidCreds =
        err.code === 'INVALID_CREDENTIALS' ||
        (err.message && err.message.toLowerCase().includes('incorrect master password'));

      if (isNotFound) {
        setErrorDetails({
          type: 'USER_NOT_FOUND',
          email: cleanEmail,
          message: `No vault exists for "${cleanEmail}". Create your free zero-knowledge vault now.`,
        });
      } else if (isInvalidCreds) {
        setErrorDetails({
          type: 'INVALID_CREDENTIALS',
          email: cleanEmail,
          message:
            'Incorrect master password. Master vault key unwrap failed. Check your password or recover using your Shamir shares.',
        });
      } else {
        setErrorDetails({
          type: 'GENERAL',
          message:
            err.message ||
            'Authentication failed. Please verify your email and master password.',
        });
      }
    } finally {
      setIsSubmitting(false);
      setStatusMessage('');
    }
  };

  return (
    <div className="w-full max-w-md mx-auto animate-fade-in">
      {/* Brand Header */}
      <div className="text-center mb-6">
        <div className="inline-flex h-12 w-12 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 items-center justify-center text-zinc-900 dark:text-[#ffd439] mb-3 shadow-sm">
          <Lock className="h-5 w-5" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Sign In to Your Vault
        </h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
          Zero-knowledge client-side authentication & key derivation
        </p>
      </div>

      {/* Form Card */}
      <div className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-6 sm:p-7 shadow-sm">
        {/* Error Banners */}
        {errorDetails && (
          <div className="mb-5 animate-fade-in">
            {errorDetails.type === 'USER_NOT_FOUND' ? (
              <div className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/90 dark:bg-amber-950/40 p-4 text-xs">
                <div className="flex items-start gap-3">
                  <div className="h-7 w-7 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-[#ffd439] flex items-center justify-center shrink-0 mt-0.5">
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-amber-900 dark:text-amber-200 text-xs">
                        Account Does Not Exist
                      </p>
                      <span className="text-[10px] uppercase tracking-wider font-mono font-bold text-amber-700 dark:text-amber-400">
                        Not Found
                      </span>
                    </div>
                    <p className="text-amber-800 dark:text-amber-300/90 leading-relaxed">
                      No vault is registered for{' '}
                      <span className="font-semibold underline decoration-amber-400/60 font-mono">
                        {errorDetails.email}
                      </span>
                      . Please sign up to initialize your encrypted vault.
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => onNavigateRegister?.(errorDetails.email)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-[#ffd439] dark:hover:bg-[#f59e0b] text-white dark:text-zinc-950 font-semibold text-xs tracking-wide transition-all shadow-sm cursor-pointer"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>Sign Up with this Email</span>
                        <ArrowRight className="h-3 w-3 ml-0.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : errorDetails.type === 'INVALID_CREDENTIALS' ? (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/90 dark:bg-rose-950/40 p-4 text-xs">
                <div className="flex items-start gap-3">
                  <div className="h-7 w-7 rounded-lg bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
                    <AlertCircle className="h-4 w-4" />
                  </div>
                  <div className="flex-1 space-y-1">
                    <p className="font-bold text-rose-900 dark:text-rose-200 text-xs">
                      Incorrect Master Password
                    </p>
                    <p className="text-rose-800 dark:text-rose-300/90 leading-relaxed">
                      {errorDetails.message}
                    </p>
                    <div className="pt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onNavigateRecover}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-200/80 hover:bg-rose-200 dark:bg-rose-900/40 dark:hover:bg-rose-900/60 text-rose-900 dark:text-rose-200 font-semibold text-xs transition-colors cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Recover Vault Keys</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-300 text-xs leading-relaxed">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400 mt-0.5" />
                <span>{errorDetails.message}</span>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              htmlFor="login-email"
            >
              Account Email
            </label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errorDetails) setErrorDetails(null);
              }}
              placeholder="name@example.com"
              className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-[#ffd439] focus:ring-2 focus:ring-[#ffd439]/20 transition-all font-mono"
              required
              autoComplete="email"
              disabled={isSubmitting}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                htmlFor="login-password"
              >
                Master Password
              </label>
              <button
                type="button"
                onClick={onNavigateRecover}
                className="text-xs text-amber-700 dark:text-[#ffd439] hover:underline font-medium transition-colors cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errorDetails) setErrorDetails(null);
              }}
              placeholder="••••••••••••"
              className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-[#ffd439] focus:ring-2 focus:ring-[#ffd439]/20 font-mono transition-all"
              required
              autoComplete="current-password"
              disabled={isSubmitting}
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-[#ffd439] dark:hover:bg-[#f59e0b] active:scale-[0.99] text-white dark:text-zinc-950 font-semibold text-sm tracking-wide transition-all cursor-pointer disabled:opacity-50 mt-2 shadow-sm"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-[#ffd439] dark:text-zinc-950" />
                <span>{statusMessage || 'Unlocking Vault...'}</span>
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4" />
                <span>Unlock Vault</span>
                <ArrowRight className="h-4 w-4 ml-0.5" />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-zinc-100 dark:border-zinc-800/80 text-center">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Don't have a vault yet?{' '}
            <button
              type="button"
              onClick={() => onNavigateRegister?.(email)}
              className="text-amber-700 dark:text-[#ffd439] hover:underline font-semibold cursor-pointer ml-1"
            >
              Create Account
            </button>
          </p>
        </div>
      </div>

      {/* Clean trust note */}
      <div className="mt-5 flex items-center justify-center gap-1.5 text-xs text-zinc-400 dark:text-zinc-500">
        <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
        <span>PBKDF2-SHA256 • Client-Side AES-256 Key Unwrap</span>
      </div>
    </div>
  );
}
