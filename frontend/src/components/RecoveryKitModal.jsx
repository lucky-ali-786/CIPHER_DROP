/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Download,
  Copy,
  Check,
  Shield,
  Key,
  Users,
  AlertTriangle,
  X,
} from 'lucide-react';
import { useToast } from '../context/ToastContext.jsx';

export default function RecoveryKitModal({ kit, onClose }) {
  const { toast } = useToast();
  const [copiedShare2, setCopiedShare2] = useState(false);
  const [copiedShare3, setCopiedShare3] = useState(false);

  if (!kit) return null;

  const handleCopyShare2 = () => {
    navigator.clipboard.writeText(kit.share2);
    setCopiedShare2(true);
    toast.info('Personal recovery share copied to clipboard');
    setTimeout(() => setCopiedShare2(false), 2000);
  };

  const handleCopyShare3 = () => {
    navigator.clipboard.writeText(kit.share3);
    setCopiedShare3(true);
    toast.info('Emergency contact share copied to clipboard');
    setTimeout(() => setCopiedShare3(false), 2000);
  };

  const handleDownloadRecoveryCard = () => {
    const content = `=====================================================
CIPHERDROP ENCRYPTED VAULT - RECOVERY CARD
=====================================================
Account: ${kit.email}
Emergency Contact: ${kit.emergencyContactEmail || 'Not specified'}
Generated: ${new Date().toISOString()}

Your vault uses multi-share secret recovery. Any 2 of the 3 shares 
allow you to restore your vault access and set a new password.

-----------------------------------------------------
YOUR PERSONAL RECOVERY SHARE (SHARE 2 of 3):
${kit.share2}
-----------------------------------------------------

EMERGENCY CONTACT SHARE (SHARE 3 of 3):
(Give this to your trusted emergency contact)
${kit.share3}
-----------------------------------------------------

INSTRUCTIONS FOR ACCOUNT RECOVERY:
1. Navigate to CipherDrop and click "Forgot password?".
2. Enter your account email and verify the 6-digit verification code.
3. The server releases Share 1.
4. Paste YOUR Share 2 (or have your emergency contact provide Share 3).
5. The application reconstructs your access keys and lets you set a new password.

SECURITY NOTICE:
CipherDrop does not store your password or personal recovery shares.
If you lose this file and cannot contact your emergency person,
your vault cannot be recovered.
=====================================================`;

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `CipherDrop-Recovery-Card-${kit.email.replace(/[^a-zA-Z0-9]/g, '_')}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Recovery card downloaded');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/70 dark:bg-black/85 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 rounded-2xl max-w-xl w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto relative">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center text-amber-900 dark:text-[#ffd439] shrink-0">
              <Shield className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                Vault Recovery Kit
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Multi-Share Emergency Backup
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-white transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 rounded-xl p-3.5 mb-5 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200/90 leading-relaxed">
          <AlertTriangle className="h-4.5 w-4.5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
          <div>
            <p className="font-semibold text-amber-900 dark:text-amber-300">
              Save these recovery shares:
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-200/80 mt-0.5">
              CipherDrop maintains zero knowledge of your Master Password. If your credentials are ever lost, you must possess either Share 2 or Share 3 to restore access.
            </p>
          </div>
        </div>

        <div className="space-y-4 mb-6">
          {/* Share 2 */}
          <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <Key className="h-3.5 w-3.5 text-[#ffd439]" />
                <span>Share 2 (Your Personal Share)</span>
              </span>
              <button
                type="button"
                onClick={handleCopyShare2}
                className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer border border-zinc-200 dark:border-zinc-800 shadow-sm"
              >
                {copiedShare2 ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedShare2 ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <div className="font-mono text-xs text-zinc-700 dark:text-zinc-300 bg-white dark:bg-zinc-900 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 break-all select-all">
              {kit.share2}
            </div>
          </div>

          {/* Share 3 */}
          <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <Users className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                <span>Share 3 (Emergency Contact Share)</span>
              </span>
              <button
                type="button"
                onClick={handleCopyShare3}
                className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer border border-zinc-200 dark:border-zinc-800 shadow-sm"
              >
                {copiedShare3 ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedShare3 ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            {kit.emergencyContactEmail && (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-2">
                Designated recipient:{' '}
                <strong className="text-zinc-700 dark:text-zinc-200 font-medium">
                  {kit.emergencyContactEmail}
                </strong>
              </p>
            )}
            <div className="font-mono text-xs text-zinc-700 dark:text-zinc-300 bg-white dark:bg-zinc-900 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 break-all select-all">
              {kit.share3}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadRecoveryCard}
            className="w-full sm:flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-[#ffd439] dark:hover:bg-[#f59e0b] active:scale-[0.99] text-white dark:text-zinc-950 font-semibold text-xs tracking-wide transition-all cursor-pointer shadow-sm"
          >
            <Download className="h-4 w-4" />
            <span>Download Recovery Kit (.txt)</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold transition-colors cursor-pointer"
          >
            Open Vault
          </button>
        </div>
      </div>
    </div>
  );
}
