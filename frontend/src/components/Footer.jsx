/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Mail, Linkedin, ExternalLink } from 'lucide-react';

export default function Footer({ onOpenPrivacyPolicy, onOpenContact }) {
  const scrollToSection = (id) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <footer className="border-t border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#09090b] text-zinc-600 dark:text-zinc-400 py-10 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          {/* Brand with Shield Emblem */}
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-zinc-900 dark:bg-zinc-900 p-0.5 border border-amber-500/30 flex items-center justify-center shrink-0 shadow-sm">
              <img
                src="/assets/aistudio/image_0293333b.png"
                alt="CipherDrop Shield Emblem"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm tracking-tight text-zinc-900 dark:text-zinc-50">
                  CipherDrop
                </span>
                <span className="text-zinc-400 dark:text-zinc-600">·</span>
                <span className="text-xs text-zinc-500">
                  Zero-Knowledge Document Vault
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-zinc-400 dark:text-zinc-500 font-mono">
                <span>Support:</span>
                <a
                  href="mailto:luckyali7666@gmail.com"
                  className="text-amber-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1"
                >
                  <Mail className="h-3 w-3" />
                  luckyali7666@gmail.com
                </a>
                <span>·</span>
                <a
                  href="https://www.linkedin.com/in/lucky-ali-82b499331/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                >
                  <Linkedin className="h-3 w-3" />
                  Lucky Ali
                </a>
              </div>
            </div>
          </div>

          {/* Clean Nav Links */}
          <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium">
            <button
              type="button"
              onClick={() => scrollToSection('architecture')}
              className="hover:text-zinc-900 dark:hover:text-amber-400 transition-colors cursor-pointer"
            >
              Architecture
            </button>
            <button
              type="button"
              onClick={onOpenPrivacyPolicy}
              className="text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors font-semibold cursor-pointer underline-offset-4 hover:underline"
            >
              Privacy Policy
            </button>
            {onOpenContact ? (
              <button
                type="button"
                onClick={onOpenContact}
                className="hover:text-zinc-900 dark:hover:text-amber-400 transition-colors cursor-pointer font-medium"
              >
                Contact & Support
              </button>
            ) : (
              <a
                href="mailto:luckyali7666@gmail.com"
                className="hover:text-zinc-900 dark:hover:text-amber-400 transition-colors cursor-pointer"
              >
                Contact Support
              </a>
            )}
            <a
              href="https://www.linkedin.com/in/lucky-ali-82b499331/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
            >
              <Linkedin className="h-3 w-3" />
              <span>LinkedIn</span>
            </a>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-zinc-100 dark:border-zinc-900 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-zinc-400 dark:text-zinc-500 font-mono">
          <p>© {new Date().getFullYear()} CipherDrop. Client-side cryptography with zero server-side plaintext access.</p>
          <div className="flex items-center gap-3">
            <a href="mailto:luckyali7666@gmail.com" className="hover:text-amber-400 underline inline-flex items-center gap-1">
              <Mail className="h-3 w-3" />
              <span>luckyali7666@gmail.com</span>
            </a>
            <span>·</span>
            <a
              href="https://www.linkedin.com/in/lucky-ali-82b499331/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-sky-400 underline inline-flex items-center gap-1"
            >
              <Linkedin className="h-3 w-3" />
              <span>LinkedIn Profile</span>
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
