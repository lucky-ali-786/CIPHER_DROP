/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { X, KeyRound, UserPlus, HelpCircle, ShieldCheck } from 'lucide-react';
import LoginScreen from '../screens/LoginScreen.jsx';
import RegisterScreen from '../screens/RegisterScreen.jsx';
import RecoveryScreen from '../screens/RecoveryScreen.jsx';

export default function AuthModal({
  isOpen,
  onClose,
  initialView = 'login',
  initialEmail = '',
  onOpenPrivacyPolicy,
}) {
  const [view, setView] = useState(initialView);
  const [email, setEmail] = useState(initialEmail);

  useEffect(() => {
    if (isOpen) {
      setView(initialView);
      setEmail(initialEmail);
    }
  }, [isOpen, initialView, initialEmail]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto animate-fadeIn"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/75 backdrop-blur-md transition-opacity"
      />

      {/* Modal Dialog Card */}
      <div className="relative w-full max-w-lg z-10 my-auto rounded-3xl bg-white dark:bg-[#0c0c0e] border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden transition-all">
        {/* Top Header / Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-[#121215]/80 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <div className="relative h-8 w-8 rounded-lg bg-zinc-900 dark:bg-zinc-900 p-0.5 border border-amber-500/40 flex items-center justify-center shrink-0 shadow-sm">
              <img
                src="/assets/aistudio/image_0293333b.png"
                alt="CipherDrop Brand Emblem"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <span className="text-xs font-bold tracking-tight text-zinc-900 dark:text-zinc-100 block">
                CipherDrop Security Gateway
              </span>
              <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-mono block">
                Zero-Knowledge Encrypted Vault
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Tab Navigator */}
        <div className="px-6 pt-5 flex justify-center">
          <div className="inline-flex p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-inner">
            <button
              type="button"
              onClick={() => setView('login')}
              className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                view === 'login'
                  ? 'bg-amber-500 text-zinc-950 shadow-sm font-bold'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </button>

            <button
              type="button"
              onClick={() => setView('register')}
              className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                view === 'register'
                  ? 'bg-amber-500 text-zinc-950 shadow-sm font-bold'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Create Vault</span>
            </button>

            <button
              type="button"
              onClick={() => setView('recover')}
              className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                view === 'recover'
                  ? 'bg-amber-500 text-zinc-950 shadow-sm font-bold'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
              }`}
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span>Recover</span>
            </button>
          </div>
        </div>

        {/* Body content */}
        <div className="p-6">
          {view === 'login' && (
            <LoginScreen
              initialEmail={email}
              onNavigateRegister={(emailToPrefill) => {
                if (emailToPrefill) setEmail(emailToPrefill);
                setView('register');
              }}
              onNavigateRecover={() => setView('recover')}
            />
          )}

          {view === 'register' && (
            <RegisterScreen
              initialEmail={email}
              onNavigateLogin={(emailToPrefill) => {
                if (emailToPrefill) setEmail(emailToPrefill);
                setView('login');
              }}
            />
          )}

          {view === 'recover' && (
            <RecoveryScreen
              initialEmail={email}
              onNavigateLogin={(emailToPrefill) => {
                if (emailToPrefill) setEmail(emailToPrefill);
                setView('login');
              }}
              onNavigateRegister={(emailToPrefill) => {
                if (emailToPrefill) setEmail(emailToPrefill);
                setView('register');
              }}
            />
          )}
        </div>

        {/* Modal Privacy Footer Link */}
        {onOpenPrivacyPolicy && (
          <div className="px-6 py-3 border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 flex items-center justify-between text-[11px] text-zinc-400">
            <span>Client-side cryptography (AES-256-GCM)</span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPrivacyPolicy();
              }}
              className="text-amber-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <ShieldCheck className="h-3 w-3" />
              <span>Privacy Policy</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
