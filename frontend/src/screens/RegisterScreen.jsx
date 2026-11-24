/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Key,
  ArrowRight,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Mail,
  ShieldCheck,
  LogIn,
  Info,
} from 'lucide-react';
import { useVault } from '../context/VaultContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function RegisterScreen({ onNavigateLogin, initialEmail = '' }) {
  const { registerStep1, registerStep2 } = useVault();
  const { toast } = useToast();

  // Form states
  const [step, setStep] = useState(1); // 1 = Details, 2 = 6-Digit OTP
  const [email, setEmail] = useState(initialEmail || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [emergencyContactEmail, setEmergencyContactEmail] = useState('');
  const [otp, setOtp] = useState('');

  // Execution states
  const [errorDetails, setErrorDetails] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [verificationToken, setVerificationToken] = useState('');
  const [intermediateState, setIntermediateState] = useState(null);
  const [demoCodeHint, setDemoCodeHint] = useState('');

  useEffect(() => {
    if (initialEmail) {
      setEmail(initialEmail);
    }
  }, [initialEmail]);

  const handleStep1Submit = async (e) => {
    e.preventDefault();
    setErrorDetails(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorDetails({
        type: 'VALIDATION',
        message: 'Email and Master Password are required.',
      });
      return;
    }

    if (password.length < 8) {
      setErrorDetails({
        type: 'VALIDATION',
        message: 'Master Password must be at least 8 characters long.',
      });
      return;
    }

    if (password !== confirmPassword) {
      setErrorDetails({
        type: 'VALIDATION',
        message: 'Master passwords do not match.',
      });
      return;
    }

    setIsSubmitting(true);
    setStatusMessage('Generating zero-knowledge vault keys & Shamir shares...');

    try {
      const res = await registerStep1({
        email: cleanEmail,
        password,
        emergencyContactEmail: emergencyContactEmail.trim() || undefined,
      });

      setVerificationToken(res.verificationToken);
      setIntermediateState(res.intermediateState);
      setDemoCodeHint('123456');
      setStep(2);
    } catch (err) {
      console.error('Registration step 1 failed:', err);
      if (err.code === 'ACCOUNT_ALREADY_EXISTS') {
        setErrorDetails({
          type: 'ACCOUNT_ALREADY_EXISTS',
          email: cleanEmail,
          message: `An account already exists for "${cleanEmail}". Please log in instead.`,
        });
      } else {
        setErrorDetails({
          type: 'GENERAL',
          message: err.message || 'Key generation or registration request failed.',
        });
      }
    } finally {
      setIsSubmitting(false);
      setStatusMessage('');
    }
  };

  const handleStep2Submit = async (e) => {
    e.preventDefault();
    setErrorDetails(null);

    const cleanOtp = otp.trim();
    if (!cleanOtp || cleanOtp.length !== 6) {
      setErrorDetails({
        type: 'VALIDATION',
        message: 'Please enter the 6-digit verification code.',
      });
      return;
    }

    setIsSubmitting(true);
    setStatusMessage('Verifying code, unwrapping keys & opening vault...');

    try {
      await registerStep2(cleanOtp, verificationToken, intermediateState);
      toast.success('Vault created successfully! Cryptographic keys initialized');
    } catch (err) {
      console.error('OTP verification failed:', err);
      setErrorDetails({
        type: 'OTP_ERROR',
        message: err.message || 'Verification code failed. Please use 123456.',
      });
    } finally {
      setIsSubmitting(false);
      setStatusMessage('');
    }
  };

  return (
    <div className="w-full max-w-md mx-auto animate-fade-in">
      {/* Header */}
      <div className="text-center mb-6">
        <div className="inline-flex h-12 w-12 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 items-center justify-center text-zinc-900 dark:text-[#ffd439] mb-3 shadow-sm">
          <Key className="h-5 w-5" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Create Encrypted Vault
        </h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
          {step === 1
            ? 'Generate client-side AES-256 keys & Shamir recovery shares'
            : `Enter the 6-digit code for ${email}`}
        </p>
      </div>

      {/* Card */}
      <div className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-6 sm:p-7 shadow-sm">
        {/* Error Banners */}
        {errorDetails && (
          <div className="mb-5 animate-fade-in">
            {errorDetails.type === 'ACCOUNT_ALREADY_EXISTS' ? (
              <div className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/90 dark:bg-amber-950/40 p-4 text-xs">
                <div className="flex items-start gap-3">
                  <div className="h-7 w-7 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-[#ffd439] flex items-center justify-center shrink-0 mt-0.5">
                    <Info className="h-4 w-4" />
                  </div>
                  <div className="flex-1 space-y-1">
                    <p className="font-bold text-amber-900 dark:text-amber-200 text-xs">
                      Account Already Exists
                    </p>
                    <p className="text-amber-800 dark:text-amber-300/90 leading-relaxed">
                      {errorDetails.message}
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => onNavigateLogin?.(errorDetails.email)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-[#ffd439] dark:hover:bg-[#f59e0b] text-white dark:text-zinc-950 font-semibold text-xs tracking-wide transition-all shadow-sm cursor-pointer"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        <span>Sign In Instead</span>
                        <ArrowRight className="h-3 w-3 ml-0.5" />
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

        {step === 1 ? (
          /* Step 1: User & Password Details */
          <form onSubmit={handleStep1Submit} className="space-y-4">
            <div>
              <label
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                htmlFor="reg-email"
              >
                Account Email
              </label>
              <input
                id="reg-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorDetails) setErrorDetails(null);
                }}
                placeholder="name@example.com"
                className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-[#ffd439] focus:ring-2 focus:ring-[#ffd439]/20 font-mono transition-all"
                required
                disabled={isSubmitting}
              />
            </div>

            <div>
              <label
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                htmlFor="reg-password"
              >
                Master Password
              </label>
              <input
                id="reg-password"
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorDetails) setErrorDetails(null);
                }}
                placeholder="Minimum 8 characters"
                className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-[#ffd439] focus:ring-2 focus:ring-[#ffd439]/20 font-mono transition-all"
                required
                disabled={isSubmitting}
              />
            </div>

            <div>
              <label
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                htmlFor="reg-confirm"
              >
                Confirm Master Password
              </label>
              <input
                id="reg-confirm"
                type="password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (errorDetails) setErrorDetails(null);
                }}
                placeholder="Re-enter password"
                className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-[#ffd439] focus:ring-2 focus:ring-[#ffd439]/20 font-mono transition-all"
                required
                disabled={isSubmitting}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                  htmlFor="reg-emergency"
                >
                  Emergency Contact Email{' '}
                  <span className="text-zinc-400 dark:text-zinc-500 font-normal">
                    (Optional)
                  </span>
                </label>
              </div>
              <input
                id="reg-emergency"
                type="email"
                value={emergencyContactEmail}
                onChange={(e) => setEmergencyContactEmail(e.target.value)}
                placeholder="trusted.contact@example.com"
                className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-[#ffd439] focus:ring-2 focus:ring-[#ffd439]/20 font-mono transition-all"
                disabled={isSubmitting}
              />
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5">
                Recipient for Shamir share 3 for emergency multi-party recovery.
              </p>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-[#ffd439] dark:hover:bg-[#f59e0b] active:scale-[0.99] text-white dark:text-zinc-950 font-semibold text-sm tracking-wide transition-all cursor-pointer disabled:opacity-50 mt-2 shadow-sm"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#ffd439] dark:text-zinc-950" />
                  <span>{statusMessage || 'Setting up Vault...'}</span>
                </>
              ) : (
                <>
                  <span>Generate Keys & Initialize</span>
                  <ArrowRight className="h-4 w-4 ml-0.5" />
                </>
              )}
            </button>
          </form>
        ) : (
          /* Step 2: 6-Digit OTP Verification */
          <form onSubmit={handleStep2Submit} className="space-y-4 animate-fade-in">
            <div className="text-center py-2">
              <div className="inline-flex p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-[#ffd439] mb-3 shadow-sm">
                <Mail className="h-5 w-5" />
              </div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                Enter 6-Digit Verification Code
              </label>
              <input
                type="text"
                maxLength={6}
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value.replace(/\D/g, ''));
                  if (errorDetails) setErrorDetails(null);
                }}
                placeholder="123456"
                className="w-48 mx-auto text-center font-mono text-2xl tracking-[0.3em] rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 py-3 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-300 dark:placeholder:text-zinc-700 focus:outline-none focus:border-[#ffd439] focus:ring-2 focus:ring-[#ffd439]/20"
                autoFocus
                disabled={isSubmitting}
              />
              {demoCodeHint && (
                <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/10 text-amber-800 dark:text-[#ffd439] text-[11px] font-mono">
                  <span>Code:</span>
                  <button
                    type="button"
                    onClick={() => setOtp(demoCodeHint)}
                    className="font-bold underline cursor-pointer hover:opacity-80"
                  >
                    {demoCodeHint} (Click to fill)
                  </button>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting || otp.length !== 6}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-[#ffd439] dark:hover:bg-[#f59e0b] active:scale-[0.99] text-white dark:text-zinc-950 font-semibold text-sm tracking-wide transition-all cursor-pointer disabled:opacity-50 mt-2 shadow-sm"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#ffd439] dark:text-zinc-950" />
                  <span>{statusMessage || 'Unlocking Vault...'}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Verify Code & Open Vault</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setStep(1)}
              className="w-full text-center text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 mt-2 cursor-pointer"
            >
              Back to account details
            </button>
          </form>
        )}

        <div className="mt-6 pt-5 border-t border-zinc-100 dark:border-zinc-800/80 text-center">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Already have a vault?{' '}
            <button
              type="button"
              onClick={() => onNavigateLogin?.(email)}
              className="text-amber-700 dark:text-[#ffd439] hover:underline font-semibold cursor-pointer ml-1"
            >
              Sign In
            </button>
          </p>
        </div>
      </div>

      {/* Trust footer */}
      <div className="mt-5 flex items-center justify-center gap-1.5 text-xs text-zinc-400 dark:text-zinc-500">
        <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
        <span>Shamir 2-of-3 Secret Sharing • Zero Server Knowledge</span>
      </div>
    </div>
  );
}
