/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  ShieldCheck,
  KeyRound,
  Cpu,
  Layers,
  Radio,
  FileCheck2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useVault } from '../context/VaultContext.jsx';

export default function TelemetryDrawer({ files = [] }) {
  const { user, mvk, isVaultUnlocked } = useVault();
  const [isOpen, setIsOpen] = useState(false);

  const pendingOrScanning = files.filter(
    (f) => f.scanStatus === 'PENDING' || f.scanStatus === 'SCANNING'
  ).length;

  const isEventualZK = pendingOrScanning > 0;
  const isAbsoluteZK = files.length > 0 && pendingOrScanning === 0;

  return (
    <div className="border-t border-zinc-800 bg-[#090b0f] fixed bottom-0 left-0 right-0 z-40">
      {/* Collapsed Status Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between text-xs">
        <div className="flex flex-wrap items-center gap-3">
          {/* MVK RAM Status */}
          <div className="flex items-center gap-1.5 text-zinc-300">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isVaultUnlocked ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <span className="text-zinc-500 text-[11px]">RAM:</span>
            <span className="font-mono text-[11px] text-zinc-200">
              {isVaultUnlocked ? 'MVK Active (extractable: false)' : 'Locked'}
            </span>
          </div>

          <span className="text-zinc-700 hidden sm:inline">•</span>

          {/* Password Privacy */}
          <div className="hidden sm:flex items-center gap-1.5 text-zinc-300">
            <span className="text-zinc-500 text-[11px]">Password:</span>
            <span className="font-mono text-[11px] text-zinc-200">Client-Side PBKDF2 Only</span>
          </div>

          <span className="text-zinc-700 hidden md:inline">•</span>

          {/* Storage Invariant */}
          <div className="hidden md:flex items-center gap-1.5 text-zinc-300">
            <span className="text-zinc-500 text-[11px]">Storage:</span>
            <span
              className={`font-mono text-[11px] ${
                isEventualZK ? 'text-blue-400' : 'text-zinc-200'
              }`}
            >
              {isEventualZK
                ? 'Eventual Zero-Knowledge (Active Scan)'
                : 'Absolute Zero-Knowledge (Outbox Purged)'}
            </span>
          </div>
        </div>

        {/* Toggle Button */}
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-1 px-2 py-0.5 rounded text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900 transition-colors text-[11px] cursor-pointer"
        >
          <span>Cryptographic Specs</span>
          {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
        </button>
      </div>

      {/* Expanded Security Inspector */}
      {isOpen && (
        <div className="border-t border-zinc-800 bg-[#0c0e14] px-4 sm:px-6 py-4 max-h-[50vh] overflow-y-auto">
          <div className="max-w-7xl mx-auto space-y-4">
            <div className="flex items-center justify-between gap-3 pb-2 border-b border-zinc-800">
              <div>
                <h3 className="text-xs font-bold text-zinc-200 uppercase tracking-wider font-mono">
                  Cryptographic Protocol Assertions
                </h3>
              </div>
              <div className="font-mono text-[11px] text-zinc-400">
                AES-256-GCM • AES-KW 256 • RSA-OAEP 2048
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Specification 1: Key Hierarchy */}
              <div className="bg-zinc-950 border border-zinc-850 rounded-lg p-3 space-y-2">
                <div className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Two-Tier Key Hierarchy</span>
                </div>
                <div className="font-mono text-[11px] text-zinc-400 space-y-1">
                  <div>1. Raw Password (RAM Only)</div>
                  <div className="text-zinc-500 pl-3">|- PBKDF2 (100k iter, SHA-256)</div>
                  <div className="text-zinc-300 pl-6">|-- KEK (AES-KW, extractable: false)</div>
                  <div className="text-zinc-300 pl-6">\-- clientPasswordHash (Hex)</div>
                  <div>2. Master Vault Key (MVK)</div>
                  <div className="text-zinc-300 pl-6">\-- Wrapped by KEK (userEncryptedMVK)</div>
                  <div>3. Document Key (DEK)</div>
                  <div className="text-zinc-300 pl-6">\-- AES-256-GCM key per object</div>
                </div>
              </div>

              {/* Specification 2: Dual-Wrapping */}
              <div className="bg-zinc-950 border border-zinc-850 rounded-lg p-3 space-y-2">
                <div className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                  <FileCheck2 className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Asymmetric Dual-Wrapping</span>
                </div>
                <div className="font-mono text-[11px] text-zinc-400 space-y-1">
                  <div>Upload Pipeline:</div>
                  <div className="text-zinc-300 pl-3">Wrap #1: MVK (AES-KW) -&gt; userEncryptedDEK</div>
                  <div className="text-zinc-300 pl-3">Wrap #2: Worker RSA-OAEP -&gt; workerEncryptedDEK</div>
                  <div className="text-zinc-500 mt-2">
                    Threat scanner decrypts document in isolated worker RAM. Outbox destroyed once verified clean.
                  </div>
                </div>
              </div>

              {/* Specification 3: Shamir SSS */}
              <div className="bg-zinc-950 border border-zinc-850 rounded-lg p-3 space-y-2">
                <div className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-purple-400" />
                  <span>(2, 3) Shamir Secret Sharing</span>
                </div>
                <div className="font-mono text-[11px] text-zinc-400 space-y-1">
                  <div>Finite Field GF(2^8) (mod 0x11b):</div>
                  <div className="text-zinc-300 pl-3">Share 1: Stored on Vault Database</div>
                  <div className="text-zinc-300 pl-3">Share 2: Customer Recovery Card</div>
                  <div className="text-zinc-300 pl-3">Share 3: Emergency Contact</div>
                  <div className="text-zinc-500 mt-2">
                    Lagrange interpolation at x = 0 reconstructs MVK from any 2 shares.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
