/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { X, ShieldCheck, Lock, Mail, Key, EyeOff, ServerOff, FileCheck, Linkedin, ExternalLink } from 'lucide-react';

export default function PrivacyPolicyModal({ isOpen, onClose }) {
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-black/75 backdrop-blur-md animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-policy-title"
    >
      <div
        className="relative w-full max-w-2xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl p-6 sm:p-8 text-zinc-900 dark:text-zinc-100 transition-colors my-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Brand Emblem */}
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="relative h-11 w-11 rounded-xl bg-zinc-900 dark:bg-zinc-900 p-1 border border-amber-500/30 flex items-center justify-center shrink-0 shadow-lg shadow-amber-500/10">
              <img
                src="/assets/aistudio/image_0293333b.png"
                alt="CipherDrop Brand Shield"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <h2
                id="privacy-policy-title"
                className="text-lg sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50"
              >
                Privacy Policy & Zero-Knowledge Architecture
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Last updated: October 2026 · True End-to-End Client-Side Cryptography
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900"
            aria-label="Close Privacy Policy"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="mt-6 space-y-6 max-h-[60vh] overflow-y-auto pr-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed font-sans">
          {/* Section 1: Core Zero-Knowledge Guarantee */}
          <div className="p-4 rounded-xl bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20">
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-semibold mb-1.5">
              <EyeOff className="h-4 w-4" />
              <span>Core Zero-Knowledge Guarantee</span>
            </div>
            <p className="text-xs text-zinc-700 dark:text-zinc-300">
              CipherDrop is engineered on strict mathematical zero-knowledge principles. We do not, and
              mathematically cannot, read your files, inspect document contents, or recover your raw Master Vault Key.
              All cryptographic primitives run exclusively in your client device browser using the Web Cryptography API.
            </p>
          </div>

          {/* Section 2: How Encryption Works */}
          <div>
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2 text-sm mb-2">
              <Lock className="h-4 w-4 text-amber-500" />
              1. Client-Side Cryptographic Mechanics
            </h3>
            <ul className="space-y-2 text-xs pl-6 list-disc text-zinc-600 dark:text-zinc-400">
              <li>
                <strong className="text-zinc-800 dark:text-zinc-200">Key Derivation (PBKDF2):</strong> Your Master Password is mixed with a cryptographic account salt using 100,000 PBKDF2-SHA-256 iterations to generate your Key Encryption Key (KEK).
              </li>
              <li>
                <strong className="text-zinc-800 dark:text-zinc-200">Master Vault Key (MVK):</strong> A 256-bit AES-GCM key encrypts and decrypts all your documents. It never touches persistent storage in plaintext.
              </li>
              <li>
                <strong className="text-zinc-800 dark:text-zinc-200">Shamir's Secret Sharing (2-of-3):</strong> Emergency recovery utilizes threshold polynomial splitting, allowing key reconstruction only when the threshold of shares is provided.
              </li>
            </ul>
          </div>

          {/* Section 3: Data Storage & Transmission */}
          <div>
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2 text-sm mb-2">
              <ServerOff className="h-4 w-4 text-amber-500" />
              2. Data Storage & Transmission
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Only encrypted ciphertexts, cryptographic salts, initial verification vectors, and user account metadata are stored. Even in the event of an arbitrary server compromise or subpoena, raw document payloads cannot be decrypted without your client-side master password.
            </p>
          </div>

          {/* Section 4: Data Retention & Zero Tracking */}
          <div>
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2 text-sm mb-2">
              <FileCheck className="h-4 w-4 text-amber-500" />
              3. Zero Analytics, Tracking & Cookies
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              CipherDrop contains no tracking pixels, third-party analytics engines, behavioral profiling, or advertising networks. Session data in browser memory is wiped when you sign out or lock the vault.
            </p>
          </div>

          {/* Section 5: Direct Privacy Contact */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800">
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2 text-sm mb-2">
              <Mail className="h-4 w-4 text-amber-500" />
              4. Privacy Inquiries & Support
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mb-3">
              If you have any questions regarding cryptographic verification, vulnerability disclosures, or data privacy, reach out directly to the CipherDrop security team:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex items-center gap-3 p-3 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                <Mail className="h-4 w-4 text-amber-500 shrink-0" />
                <div className="min-w-0">
                  <span className="text-[11px] text-zinc-400 block font-mono">Official Privacy Contact:</span>
                  <a
                    href="mailto:luckyali7666@gmail.com"
                    className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline break-all"
                  >
                    luckyali7666@gmail.com
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-3 p-3 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                <Linkedin className="h-4 w-4 text-sky-500 shrink-0" />
                <div className="min-w-0">
                  <span className="text-[11px] text-zinc-400 block font-mono">Security Architect:</span>
                  <a
                    href="https://www.linkedin.com/in/lucky-ali-82b499331/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                  >
                    <span>Lucky Ali (LinkedIn)</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Action */}
        <div className="mt-6 pt-4 border-t border-zinc-200 dark:border-zinc-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-medium text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors cursor-pointer"
          >
            Close Privacy Policy
          </button>
        </div>
      </div>
    </div>
  );
}
