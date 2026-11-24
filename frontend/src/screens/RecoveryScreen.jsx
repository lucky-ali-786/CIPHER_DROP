/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  FileKey,
  KeyRound,
  ArrowRight,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Mail,
  ShieldCheck,
  RotateCw,
} from 'lucide-react';
import {
  reconstructSecret,
  generateAccountSalt,
  deriveKEK,
  deriveClientPasswordHash,
  importMVKForRotation,
  wrapMVK,
} from '../crypto/vaultCrypto.js';
import { useToast } from '../context/ToastContext.jsx';
import * as api from '../api/apiClient.js';

export default function RecoveryScreen({ onNavigateLogin, onNavigateRegister, initialEmail = '' }) {
  const { toast } = useToast();

  // Steps: 1 = Request OTP, 2 = Verify OTP, 3 = Paste Share + New Password, 4 = Success
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState(initialEmail || '');
  const [otp, setOtp] = useState('');
  const [demoCodeHint, setDemoCodeHint] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [recoveryToken, setRecoveryToken] = useState('');
  const [recoveryShare1, setRecoveryShare1] = useState('');
  const [userShare, setUserShare] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Status & Error
  const [error, setError] = useState('');
  const [errorDetails, setErrorDetails] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    if (initialEmail) {
      setEmail(initialEmail);
    }
  }, [initialEmail]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  // Step 1: Request Recovery OTP (also handles Resend)
  const handleStep1 = async (e, isResend = false) => {
    if (e) e.preventDefault();
    setError('');
    setErrorDetails(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Please provide your account email.');
      return;
    }

    setIsSubmitting(true);
    setStatusMessage(isResend ? 'Resending recovery code...' : 'Requesting recovery code...');

    try {
      const res = await api.forgotPasswordRequest(cleanEmail);
      const hint = res.demoOtp || '123456';
      setDemoCodeHint(hint);
      setResendCooldown(30);
      setStep(2);
      toast.success(
        isResend
          ? `Recovery code resent to ${cleanEmail}! Demo OTP: ${hint}`
          : `Recovery OTP dispatched to ${cleanEmail}! Demo code: ${hint}`
      );
    } catch (err) {
      console.error('Recovery request failed:', err);
      if (err.code === 'USER_NOT_FOUND') {
        setErrorDetails({
          type: 'USER_NOT_FOUND',
          email: cleanEmail,
          message: err.message || `No account found for "${cleanEmail}".`,
        });
      } else {
        setError(err.message || 'Failed to request recovery code.');
      }
    } finally {
      setIsSubmitting(false);
      setStatusMessage('');
    }
  };

  // Step 2: Verify OTP and receive Share 1
  const handleStep2 = async (e) => {
    e.preventDefault();
    setError('');

    const cleanOtp = otp.trim();
    if (!cleanOtp || cleanOtp.length !== 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    setIsSubmitting(true);
    setStatusMessage('Verifying code and releasing Recovery Share 1...');

    try {
      const res = await api.verifyRecoveryOtp({
        email: email.trim(),
        otp: cleanOtp,
      });

      setRecoveryShare1(res.recoveryShare1);
      setRecoveryToken(res.recoveryToken);
      setStep(3);
      toast.success('Recovery code verified! Server Share 1 released');
    } catch (err) {
      setError(err.message || 'Code verification failed.');
    } finally {
      setIsSubmitting(false);
      setStatusMessage('');
    }
  };

  // Step 3: Secret Reconstruction + Password Reset
  const handleStep3 = async (e) => {
    e.preventDefault();
    setError('');

    if (!userShare.trim()) {
      setError('Please provide your Share 2 or Emergency Contact Share 3.');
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

    setIsSubmitting(true);
    setStatusMessage('Reconstructing vault security keys...');

    try {
      // 1. Reconstruct secret from shares
      const recoveredMvkBytes = reconstructSecret(recoveryShare1, userShare.trim());

      setStatusMessage('Securing new password credentials...');
      const newAccountSalt = generateAccountSalt();
      const newKEK = await deriveKEK(newPassword, newAccountSalt);
      const newClientPasswordHash = await deriveClientPasswordHash(newPassword, newAccountSalt);

      setStatusMessage('Re-encrypting vault keys...');
      const tempMvkKey = await importMVKForRotation(recoveredMvkBytes);
      const newUserEncryptedMVK = await wrapMVK(tempMvkKey, newKEK);

      // Wipe raw bytes from memory
      recoveredMvkBytes.fill(0);

      setStatusMessage('Updating vault on server...');
      await api.resetPassword({
        email: email.trim(),
        recoveryToken,
        newClientPasswordHash,
        newAccountSalt,
        newUserEncryptedMVK,
      });

      setStep(4);
      toast.success('Master Password reset successfully! Your vault is restored');
    } catch (err) {
      console.error('Recovery failed:', err);
      setError(
        err.message ||
          'Failed to reconstruct vault key. Please ensure your recovery share string is formatted correctly.'
      );
    } finally {
      setIsSubmitting(false);
      setStatusMessage('');
    }
  };

  return (
    <div className="w-full max-w-md mx-auto animate-fade-in py-8 px-4">
      {/* Header */}
      <div className="text-center mb-6">
        <div className="inline-flex h-11 w-11 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 items-center justify-center text-zinc-900 dark:text-[#ffd439] mb-3 shadow-sm">
          <FileKey className="h-5 w-5" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Vault Account Recovery
        </h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
          Restore vault access using your backup recovery shares
        </p>
      </div>

      {/* Card */}
      <div className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-6 sm:p-8 shadow-sm">
        {/* General Error Banner */}
        {error && (
          <div className="flex items-start gap-2.5 p-3.5 mb-5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-300 text-xs leading-relaxed animate-fade-in">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Account Not Found Banner */}
        {errorDetails && errorDetails.type === 'USER_NOT_FOUND' && (
          <div className="p-4 mb-5 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 text-xs animate-fade-in">
            <div className="flex items-start gap-3">
              <div className="h-7 w-7 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-[#ffd439] flex items-center justify-center shrink-0 mt-0.5">
                <AlertCircle className="h-4 w-4" />
              </div>
              <div className="flex-1 space-y-2">
                <div>
                  <h4 className="font-bold text-amber-900 dark:text-amber-200">
                    Account Not Found
                  </h4>
                  <p className="text-amber-800 dark:text-amber-300/90 mt-0.5 leading-relaxed">
                    No vault is registered for <strong className="font-mono">{errorDetails.email}</strong>. Please initialize a new vault first.
                  </p>
                </div>
                {onNavigateRegister && (
                  <button
                    type="button"
                    onClick={() => onNavigateRegister(errorDetails.email)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-[#ffd439] text-white dark:text-zinc-950 font-semibold text-xs transition-transform active:scale-95 cursor-pointer shadow-sm"
                  >
                    <span>Create Vault for {errorDetails.email}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 1: Enter Email */}
        {step === 1 && (
          <form onSubmit={handleStep1} className="space-y-4">
            <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Enter your vault email address to verify account ownership. A 6-digit recovery verification code will be dispatched to your email.
            </div>

            <div>
              <label
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                htmlFor="rec-email"
              >
                Account Email
              </label>
              <input
                id="rec-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorDetails) setErrorDetails(null);
                  if (error) setError('');
                }}
                placeholder="name@example.com"
                className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-[#ffd439] focus:ring-2 focus:ring-[#ffd439]/20 transition-all font-mono"
                required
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
                  <span>Sending Code...</span>
                </>
              ) : (
                <>
                  <span>Send Verification Code</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        )}

        {/* STEP 2: Verify Recovery OTP */}
        {step === 2 && (
          <form onSubmit={handleStep2} className="space-y-4 animate-fade-in">
            <div className="text-center py-2">
              <div className="inline-flex p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-[#ffd439] mb-3 shadow-sm">
                <Mail className="h-5 w-5" />
              </div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                Enter 6-Digit Verification Code
              </label>
              <input
                id="recovery-otp-input"
                data-testid="recovery-otp-input"
                type="text"
                maxLength={6}
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value.replace(/\D/g, ''));
                  if (error) setError('');
                }}
                placeholder="123456"
                className="w-48 mx-auto text-center font-mono text-2xl tracking-[0.35em] py-2.5 px-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#ffd439] focus:ring-2 focus:ring-[#ffd439]/20"
                autoFocus
                required
              />

              {/* Demo Code Auto-fill Helper */}
              {demoCodeHint && (
                <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-[#ffd439] text-xs font-mono">
                  <span>Demo OTP:</span>
                  <button
                    type="button"
                    onClick={() => setOtp(demoCodeHint)}
                    className="font-bold underline cursor-pointer hover:opacity-80"
                    title="Click to fill 123456"
                  >
                    {demoCodeHint} (Click to auto-fill)
                  </button>
                </div>
              )}

              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-3">
                Verification code dispatched to{' '}
                <strong className="text-zinc-800 dark:text-zinc-200">{email}</strong>.
              </p>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || otp.length !== 6}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-[#ffd439] dark:hover:bg-[#f59e0b] active:scale-[0.99] text-white dark:text-zinc-950 font-semibold text-sm tracking-wide transition-all cursor-pointer disabled:opacity-50 shadow-sm"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#ffd439] dark:text-zinc-950" />
                  <span>Verifying Code...</span>
                </>
              ) : (
                <>
                  <span>Verify Code & Continue</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                disabled={resendCooldown > 0 || isSubmitting}
                onClick={() => handleStep1(null, true)}
                className="text-amber-700 dark:text-[#ffd439] hover:underline font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1"
              >
                <RotateCw className={`h-3 w-3 ${isSubmitting ? 'animate-spin' : ''}`} />
                <span>
                  {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend verification code'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setOtp('');
                  setError('');
                }}
                className="text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
              >
                ← Change Email
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: Combine Shares + Reset Password */}
        {step === 3 && (
          <form onSubmit={handleStep3} className="space-y-4 animate-fade-in">
            <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 rounded-xl p-3 text-xs text-emerald-800 dark:text-emerald-300">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-900 dark:text-emerald-200 mb-1">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                <span>Share 1 Verified & Released from Server</span>
              </div>
              <p className="text-[11px] leading-relaxed opacity-90">
                Please provide your Share 2 (from your Recovery Card) or Share 3 (from your emergency contact) to reconstruct your Master Vault Key.
              </p>
              {recoveryShare1 && (
                <code className="block font-mono text-[10px] truncate bg-emerald-100/60 dark:bg-emerald-900/40 p-1.5 rounded mt-1.5 select-all">
                  {recoveryShare1}
                </code>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                  htmlFor="user-share"
                >
                  Recovery Share (Share 2 or 3)
                </label>
              </div>
              <input
                id="user-share"
                type="text"
                value={userShare}
                onChange={(e) => setUserShare(e.target.value)}
                placeholder="2:AbCdEf... or 3:XyZ..."
                className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-[#ffd439] focus:ring-2 focus:ring-[#ffd439]/20 font-mono"
                required
              />
            </div>

            <div>
              <label
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                htmlFor="new-master-pass"
              >
                New Master Password
              </label>
              <input
                id="new-master-pass"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-[#ffd439] focus:ring-2 focus:ring-[#ffd439]/20 font-mono"
                required
              />
            </div>

            <div>
              <label
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                htmlFor="confirm-master-pass"
              >
                Confirm New Master Password
              </label>
              <input
                id="confirm-master-pass"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-[#ffd439] focus:ring-2 focus:ring-[#ffd439]/20 font-mono"
                required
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
                  <span>{statusMessage || 'Restoring Vault...'}</span>
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" />
                  <span>Recover Vault & Reset Password</span>
                </>
              )}
            </button>
          </form>
        )}

        {/* STEP 4: Success */}
        {step === 4 && (
          <div className="text-center py-4 space-y-4 animate-fade-in">
            <div className="h-12 w-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center shadow-sm">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
              Vault Access Recovered
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto leading-relaxed">
              Your vault keys have been successfully restored and re-encrypted under your new master password.
            </p>

            <button
              type="button"
              onClick={onNavigateLogin}
              className="w-full py-3 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-[#ffd439] dark:hover:bg-[#f59e0b] text-white dark:text-zinc-950 font-semibold text-sm tracking-wide transition-colors cursor-pointer shadow-sm"
            >
              Return to Sign In ➔
            </button>
          </div>
        )}

        {step !== 4 && (
          <div className="mt-6 pt-5 border-t border-zinc-100 dark:border-zinc-800/80 text-center">
            <button
              type="button"
              onClick={onNavigateLogin}
              className="text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
            >
              ← Back to Sign In
            </button>
          </div>
        )}
      </div>

      {/* Clean trust note */}
      <div className="mt-6 flex items-center justify-center gap-1.5 text-xs text-zinc-400 dark:text-zinc-500">
        <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
        <span>Client-side zero-knowledge encrypted</span>
      </div>
    </div>
  );
}
