/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  Mail,
  Linkedin,
  ExternalLink,
  Copy,
  Check,
  ShieldCheck,
  Headphones,
  MessageSquare,
  Lock,
  Send,
} from 'lucide-react';
import { useToast } from '../context/ToastContext.jsx';

export default function ContactModal({ isOpen, onClose }) {
  const { toast } = useToast();
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedLinkedin, setCopiedLinkedin] = useState(false);

  const contactEmail = 'luckyali7666@gmail.com';
  const linkedinUrl = 'https://www.linkedin.com/in/lucky-ali-82b499331/';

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

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(contactEmail);
      setCopiedEmail(true);
      toast.success('Support email copied to clipboard');
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch (e) {
      toast.error('Failed to copy email');
    }
  };

  const handleCopyLinkedin = async () => {
    try {
      await navigator.clipboard.writeText(linkedinUrl);
      setCopiedLinkedin(true);
      toast.success('LinkedIn URL copied to clipboard');
      setTimeout(() => setCopiedLinkedin(false), 2000);
    } catch (e) {
      toast.error('Failed to copy LinkedIn link');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/75 backdrop-blur-md transition-opacity pointer-events-none" />

      {/* Modal Dialog Card */}
      <div className="relative w-full max-w-lg z-10 my-auto rounded-3xl bg-white dark:bg-[#0c0c0e] border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden transition-all text-zinc-900 dark:text-zinc-100">
        {/* Top Header / Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-[#121215]/80 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <div className="relative h-9 w-9 rounded-xl bg-zinc-900 dark:bg-zinc-900 p-0.5 border border-amber-500/40 flex items-center justify-center shrink-0 shadow-sm">
              <img
                src="/assets/aistudio/image_0293333b.png"
                alt="CipherDrop Brand Shield"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <h2
                id="contact-modal-title"
                className="text-sm sm:text-base font-bold tracking-tight text-zinc-900 dark:text-zinc-100 leading-tight"
              >
                Contact & Support
              </h2>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono block">
                Direct Developer & Security Inquiries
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

        {/* Modal Body */}
        <div className="p-6 space-y-5">
          {/* Intro Banner */}
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
            <Headphones className="h-5 w-5 text-amber-600 dark:text-[#ffd439] shrink-0 mt-0.5" />
            <div className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
              <span className="font-bold text-zinc-900 dark:text-zinc-100 block mb-0.5">
                We're here to help
              </span>
              Have questions regarding zero-knowledge encryption, Shamir key recovery, feature requests, or vulnerability reporting? Connect with us directly through the channels below.
            </div>
          </div>

          {/* Contact Channel Cards */}
          <div className="space-y-3">
            {/* Email Card */}
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 transition-all hover:border-amber-500/40 group">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-amber-500/15 text-amber-700 dark:text-[#ffd439] flex items-center justify-center shrink-0">
                    <Mail className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      Official Support Email
                    </h3>
                    <span className="text-[10px] text-zinc-500 font-mono">
                      Direct response within 24 hours
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-amber-500 hover:bg-amber-500/10 transition-colors cursor-pointer"
                  title="Copy email to clipboard"
                >
                  {copiedEmail ? (
                    <Check className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 mt-3 pt-3 border-t border-zinc-200/60 dark:border-zinc-800/60">
                <a
                  href={`mailto:${contactEmail}?subject=${encodeURIComponent('[CipherDrop Support] Zero-Knowledge Vault Inquiry')}`}
                  className="font-mono text-xs font-medium text-amber-700 dark:text-[#ffd439] hover:underline truncate"
                >
                  {contactEmail}
                </a>

                <a
                  href={`mailto:${contactEmail}?subject=${encodeURIComponent('[CipherDrop Support] Zero-Knowledge Vault Inquiry')}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-[#ffd439] dark:hover:bg-[#f59e0b] text-white dark:text-zinc-950 font-semibold text-xs transition-all shadow-sm active:scale-95 cursor-pointer shrink-0"
                >
                  <Send className="h-3 w-3" />
                  <span>Send Email</span>
                </a>
              </div>
            </div>

            {/* LinkedIn Card */}
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 transition-all hover:border-sky-500/40 group">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <Linkedin className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      LinkedIn Professional Profile
                    </h3>
                    <span className="text-[10px] text-zinc-500 font-mono">
                      Lucky Ali · Founder & Developer
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopyLinkedin}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-sky-500 hover:bg-sky-500/10 transition-colors cursor-pointer"
                  title="Copy LinkedIn URL"
                >
                  {copiedLinkedin ? (
                    <Check className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 mt-3 pt-3 border-t border-zinc-200/60 dark:border-zinc-800/60">
                <a
                  href={linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline truncate max-w-[220px]"
                >
                  linkedin.com/in/lucky-ali-82b499331
                </a>

                <a
                  href={linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs transition-all shadow-sm active:scale-95 cursor-pointer shrink-0"
                >
                  <ExternalLink className="h-3 w-3" />
                  <span>Connect on LinkedIn</span>
                </a>
              </div>
            </div>
          </div>

          {/* Guarantee Note */}
          <div className="flex items-center justify-between pt-2 text-[11px] text-zinc-400 font-mono">
            <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Zero-knowledge integrity guaranteed</span>
            </span>
            <span className="text-zinc-500">24/7 Response SLA</span>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold rounded-xl bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
