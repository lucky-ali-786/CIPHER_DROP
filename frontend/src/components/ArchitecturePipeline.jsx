/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ShieldCheck,
  Server,
  Database,
  Cpu,
  Trash2,
  Lock,
  ArrowDown,
  Play,
  RotateCcw,
  CheckCircle2,
  HardDrive,
  KeyRound,
  FileCode,
  Radio,
  Sparkles,
  Zap,
} from 'lucide-react';

const STAGES = [
  {
    id: 1,
    number: '01',
    title: 'Client-Side Encryption',
    badge: 'Browser WebCrypto Engine',
    description:
      "The browser generates a unique AES-256-GCM key (DEK) to encrypt the file, then wraps this DEK twice: once with the user's Master Vault Key (for user access) and once with the server's RSA Public Key (for threat scanning).",
    nodeLabel: 'Client Browser',
    nodeSub: 'AES-256-GCM + Dual DEK Wrap',
    icon: Lock,
    accent: '#ffd439',
    techTokens: [
      { label: 'Cipher', value: 'AES-256-GCM' },
      { label: 'Key Dual-Wrap', value: 'Master Key + Server RSA' },
      { label: 'Plaintext Exfiltration', value: '0% (Local Only)' },
    ],
    annotation: 'Plaintext never crosses the network wire',
  },
  {
    id: 2,
    number: '02',
    title: 'Zero-Buffer Upload',
    badge: 'Node.js PassThrough Stream',
    description:
      "The Express API receives the upload and uses a Node.js PassThrough stream to pipe the encrypted bytes directly to Backblaze B2, completely bypassing the server's hard drive and RAM.",
    nodeLabel: 'Express API Gateway',
    nodeSub: 'Stream to Backblaze B2',
    icon: Server,
    accent: '#ffd439',
    techTokens: [
      { label: 'Memory Footprint', value: '0MB (Zero-Buffer)' },
      { label: 'Storage Target', value: 'Backblaze B2 Bucket' },
      { label: 'Disk IOPS', value: 'Bypassed entirely' },
    ],
    annotation: 'Encrypted bytes streamed directly to object storage',
  },
  {
    id: 3,
    number: '03',
    title: 'Transactional Dispatch',
    badge: 'MongoDB ACID + BullMQ',
    description:
      'An ACID transaction in MongoDB saves the permanent file metadata (File table) and the temporary worker key (Outbox table), then instantly dispatches a scan job to Redis via BullMQ.',
    nodeLabel: 'Database & Queue',
    nodeSub: 'ACID Outbox + Redis BullMQ',
    icon: Database,
    accent: '#ffd439',
    techTokens: [
      { label: 'Atomicity', value: 'MongoDB 2-Phase Commit' },
      { label: 'Broker', value: 'Redis BullMQ Job' },
      { label: 'State Table', value: 'Ephemeral Outbox' },
    ],
    annotation: 'Atomic guarantee: Outbox record created alongside file metadata',
  },
  {
    id: 4,
    number: '04',
    title: 'In-Memory Threat Scan',
    badge: 'Isolated ClamAV Worker',
    description:
      'The standalone worker picks up the job, downloads the encrypted file into RAM, unwraps the worker key using the RSA Private Key, and pipes the decrypted plaintext directly into the ClamAV daemon.',
    nodeLabel: 'Scan Daemon Worker',
    nodeSub: 'RAM-Only RSA Unwrap & Scan',
    icon: Cpu,
    accent: '#ffd439',
    techTokens: [
      { label: 'Decryption Context', value: 'Volatile RAM Only' },
      { label: 'AV Engine', value: 'ClamAV UNIX Daemon' },
      { label: 'Disk Persistence', value: 'Strictly None' },
    ],
    annotation: 'Decrypted solely within ephemeral RAM for ClamAV inspection',
  },
  {
    id: 5,
    number: '05',
    title: 'The Zero-Knowledge Purge',
    badge: 'Cryptographic Disarmament',
    description:
      "If the file is clean, it is unlocked for the user. Crucially, the worker then permanently deletes the Outbox record—destroying the worker's key and ensuring the server mathematically loses all ability to ever decrypt the file again.",
    nodeLabel: 'Permanent Purge',
    nodeSub: 'Outbox Destroyed · Key Zeroed',
    icon: Trash2,
    accent: '#ffd439',
    techTokens: [
      { label: 'Outbox Record', value: 'Permanently Deleted' },
      { label: 'Server Decrypt Ability', value: 'Mathematically 0%' },
      { label: 'File State', value: 'Unlocked (Master Key Only)' },
    ],
    annotation: 'Server permanently loses the ability to ever decrypt the file',
  },
];

export default function ArchitecturePipeline({ onJumpToVault }) {
  const [activeStep, setActiveStep] = useState(1);
  const [pipeFillProgress, setPipeFillProgress] = useState(0);
  const [isSimulating, setIsSimulating] = useState(false);
  const containerRef = useRef(null);
  const cardRefs = useRef([]);
  const animationFrameRef = useRef(null);

  // Smooth scroll sync with requestAnimationFrame and fine-grained progress
  const updateScrollState = useCallback(() => {
    if (!containerRef.current) return;

    const windowHeight = window.innerHeight;
    const viewportCenter = windowHeight / 2;

    // Check card positions to determine active step and continuous pipe progress
    let closestStep = 1;
    let minDistance = Infinity;

    const cardPositions = cardRefs.current.map((el) => {
      if (!el) return { top: 0, center: 0 };
      const rect = el.getBoundingClientRect();
      return { top: rect.top, center: rect.top + rect.height / 2 };
    });

    cardPositions.forEach((pos, index) => {
      const distance = Math.abs(pos.center - viewportCenter);
      if (distance < minDistance) {
        minDistance = distance;
        closestStep = index + 1;
      }
    });

    // Calculate fine-grained continuous progress from first card center to last card center
    if (cardPositions.length >= 2 && cardPositions[0] && cardPositions[cardPositions.length - 1]) {
      const firstCenter = cardPositions[0].center;
      const lastCenter = cardPositions[cardPositions.length - 1].center;
      const totalSpan = lastCenter - firstCenter;

      if (Math.abs(totalSpan) > 10) {
        const scrolledSpan = viewportCenter - firstCenter;
        const normalized = Math.max(0, Math.min(1, scrolledSpan / totalSpan));
        // Scale to 0% to 100% pipe fill
        setPipeFillProgress(normalized * 100);
      }
    }

    if (!isSimulating) {
      setActiveStep(closestStep);
    }
  }, [isSimulating]);

  useEffect(() => {
    const onScroll = () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      animationFrameRef.current = requestAnimationFrame(updateScrollState);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    updateScrollState();

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [updateScrollState]);

  // Smoothly scroll to a specific stage card
  const scrollToStage = (stageId) => {
    setIsSimulating(false);
    setActiveStep(stageId);
    const targetEl = cardRefs.current[stageId - 1];
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  // Automated interactive simulation of the pipeline
  const runSimulation = () => {
    setIsSimulating(true);
    let current = 1;
    setActiveStep(1);

    const interval = setInterval(() => {
      current += 1;
      if (current <= STAGES.length) {
        setActiveStep(current);
        const targetEl = cardRefs.current[current - 1];
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } else {
        clearInterval(interval);
        setIsSimulating(false);
      }
    }, 1800);
  };

  return (
    <section
      id="architecture"
      ref={containerRef}
      className="relative w-full border-b border-zinc-200 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#09090b] transition-colors duration-200"
    >
      {/* Background Subtle Tech Grid */}
      <div className="absolute inset-0 bg-box-grid pointer-events-none opacity-40 dark:opacity-60" />

      {/* Ambient Glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[380px] bg-[#ffd439]/5 dark:bg-[#ffd439]/8 rounded-full blur-[140px] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16 relative">
        {/* Modern Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-zinc-200/80 dark:border-zinc-800/80">
          <div>
            <div className="flex items-center gap-2 mb-2 text-xs font-mono font-semibold tracking-wider text-amber-600 dark:text-[#ffd439] uppercase">
              <span className="w-2 h-2 rounded-full bg-[#ffd439] animate-pulse" />
              <span>Interactive Pipeline</span>
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50 text-balance">
              How Secure File Streaming Works
            </h1>
            <p className="mt-2 text-sm sm:text-base text-zinc-600 dark:text-zinc-400 max-w-2xl font-normal leading-relaxed">
              Scroll through the pipeline to inspect how files are encrypted client-side, streamed without disk buffers, scanned in volatile RAM, and permanently purged of server keys.
            </p>
          </div>

          {/* Interactive Flow Controls */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={runSimulation}
              disabled={isSimulating}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-[#ffd439] dark:hover:bg-[#f59e0b] text-white dark:text-zinc-950 text-xs font-semibold shadow-sm hover:shadow transition-all duration-150 cursor-pointer disabled:opacity-50"
            >
              {isSimulating ? (
                <>
                  <Radio className="h-3.5 w-3.5 animate-pulse text-[#ffd439] dark:text-zinc-950" />
                  <span>Simulating Flow...</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Simulate Pipeline</span>
                </>
              )}
            </button>

            {onJumpToVault && (
              <button
                type="button"
                onClick={onJumpToVault}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer shadow-xs"
              >
                <span>Jump to Vault</span>
                <ArrowDown className="h-3.5 w-3.5 text-[#ffd439]" />
              </button>
            )}
          </div>
        </div>

        {/* Quick Stage Stepper Navigation Pills with Fluid Progress Indicator */}
        <div className="py-4 overflow-x-auto no-scrollbar flex items-center gap-2 border-b border-zinc-200/60 dark:border-zinc-800/60 mb-8 sm:mb-10">
          <span className="text-xs font-mono uppercase text-zinc-400 dark:text-zinc-500 mr-2 shrink-0">
            Stages:
          </span>
          {STAGES.map((s) => {
            const isCurrent = activeStep === s.id;
            const isPassed = activeStep > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => scrollToStage(s.id)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all duration-150 cursor-pointer ${
                  isCurrent
                    ? 'bg-zinc-900 dark:bg-[#ffd439] text-white dark:text-zinc-950 font-semibold shadow-sm scale-102'
                    : isPassed
                    ? 'bg-zinc-200/70 dark:bg-zinc-800/70 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-300 dark:hover:bg-zinc-700'
                    : 'bg-zinc-100 dark:bg-zinc-900/60 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                }`}
              >
                <span className="font-mono text-[11px] opacity-75">{s.number}</span>
                <span>{s.title}</span>
                {isPassed && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />}
              </button>
            );
          })}
        </div>

        {/* Main Split: Sticky Visual Pipeline (Left) & Narrative Cards (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start relative">
          {/* LEFT: Sticky Interactive Graphic & SVG Conduit */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 z-10 order-2 lg:order-1">
            <div className="p-6 rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 shadow-md relative overflow-hidden backdrop-blur-sm">
              {/* Card Header with Live Telemetry Pulse */}
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-zinc-100 dark:border-zinc-800/60">
                <div className="flex items-center gap-2">
                  <div className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#ffd439] opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#ffd439]" />
                  </div>
                  <span className="text-xs font-mono font-medium text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">
                    Conduit Telemetry
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs font-mono text-zinc-500 dark:text-zinc-400">
                  <span className="text-[#ffd439] font-bold">Step {activeStep}</span>
                  <span>/ {STAGES.length}</span>
                </div>
              </div>

              {/* Connected Conduit Diagram */}
              <div className="relative py-2">
                {/* SVG Conduit Pipe Line */}
                <div className="absolute left-[31px] top-6 bottom-6 w-2 -translate-x-1/2 pointer-events-none">
                  {/* Background Empty Conduit Track */}
                  <div className="w-full h-full bg-zinc-200/80 dark:bg-zinc-800/80 rounded-full" />
                  
                  {/* Dynamic Glowing Amber Fluid */}
                  <div
                    className="absolute top-0 left-0 w-full bg-gradient-to-b from-[#ffd439] via-[#facc15] to-[#f59e0b] rounded-full transition-all duration-150 ease-out shadow-[0_0_12px_rgba(255,212,57,0.5)]"
                    style={{
                      height: `${Math.max(
                        8,
                        Math.min(
                          100,
                          pipeFillProgress > 0
                            ? pipeFillProgress
                            : ((activeStep - 1) / (STAGES.length - 1)) * 100
                        )
                      )}%`,
                    }}
                  />
                  
                  {/* Glowing Energy Head Pulse */}
                  <div
                    className="absolute left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-[#ffd439] shadow-[0_0_16px_#ffd439] -mt-2 transition-all duration-150 ease-out"
                    style={{
                      top: `${Math.max(
                        8,
                        Math.min(
                          100,
                          pipeFillProgress > 0
                            ? pipeFillProgress
                            : ((activeStep - 1) / (STAGES.length - 1)) * 100
                        )
                      )}%`,
                    }}
                  />
                </div>

                {/* 5 Architecture Nodes */}
                <div className="space-y-6 relative">
                  {STAGES.map((stage) => {
                    const isNodeActive = activeStep === stage.id;
                    const isNodePassed = activeStep > stage.id;
                    const IconComponent = stage.icon;

                    return (
                      <div
                        key={stage.id}
                        onClick={() => scrollToStage(stage.id)}
                        className={`flex items-start gap-4 p-3 rounded-xl transition-all duration-200 cursor-pointer ${
                          isNodeActive
                            ? 'bg-amber-500/10 dark:bg-amber-400/10 border border-amber-400/70 dark:border-[#ffd439]/50 shadow-sm translate-x-1'
                            : isNodePassed
                            ? 'bg-zinc-50 dark:bg-zinc-900/40 border border-zinc-200/50 dark:border-zinc-800/40 opacity-85 hover:opacity-100 hover:translate-x-0.5'
                            : 'bg-transparent border border-transparent opacity-50 hover:opacity-75'
                        }`}
                      >
                        {/* Node Icon Circle */}
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 z-10 transition-all duration-200 ${
                            isNodeActive
                              ? 'bg-zinc-900 dark:bg-[#ffd439] text-[#ffd439] dark:text-zinc-950 shadow-md ring-4 ring-[#ffd439]/25 scale-105'
                              : isNodePassed
                              ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200'
                              : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-400 dark:text-zinc-600'
                          }`}
                        >
                          <IconComponent className="h-5 w-5" />
                        </div>

                        {/* Node Label & Subtext */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-xs font-bold tracking-tight truncate ${
                                isNodeActive
                                  ? 'text-zinc-900 dark:text-white'
                                  : 'text-zinc-700 dark:text-zinc-300'
                              }`}
                            >
                              {stage.nodeLabel}
                            </span>
                            <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-500 shrink-0">
                              {stage.number}
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                            {stage.nodeSub}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Bottom Active Stage Highlight Callout */}
              <div className="mt-6 p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200/80 dark:border-zinc-800/80">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-zinc-400 dark:text-zinc-500">
                    STAGE {STAGES[activeStep - 1].number} GUARANTEE
                  </span>
                  <span className="font-semibold text-amber-700 dark:text-[#ffd439] flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                    <span>Verified</span>
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-zinc-700 dark:text-zinc-300 font-medium font-hand text-base">
                  "{STAGES[activeStep - 1].annotation}"
                </p>
              </div>
            </div>
          </div>

          {/* RIGHT: Detailed Narrative Cards */}
          <div className="lg:col-span-7 space-y-8 sm:space-y-10 order-1 lg:order-2">
            {STAGES.map((stage, idx) => {
              const isCurrent = activeStep === stage.id;
              const IconComponent = stage.icon;

              return (
                <div
                  key={stage.id}
                  ref={(el) => (cardRefs.current[idx] = el)}
                  className={`scroll-mt-24 p-6 sm:p-8 rounded-2xl transition-all duration-300 border ${
                    isCurrent
                      ? 'bg-white dark:bg-[#121215] border-amber-400/90 dark:border-[#ffd439]/60 shadow-xl shadow-amber-500/5 ring-1 ring-[#ffd439]/25 scale-[1.01]'
                      : 'bg-white/80 dark:bg-[#121215]/60 border-zinc-200 dark:border-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700 opacity-80 hover:opacity-100'
                  }`}
                >
                  {/* Card Header & Stage Number */}
                  <div className="flex items-center justify-between gap-4 mb-4">
                    <div className="flex items-center gap-3.5">
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-sm transition-all duration-200 ${
                          isCurrent
                            ? 'bg-zinc-900 dark:bg-[#ffd439] text-[#ffd439] dark:text-zinc-950 shadow-md ring-2 ring-[#ffd439]/30'
                            : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        <IconComponent className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-amber-600 dark:text-[#ffd439]">
                            {stage.number}.
                          </span>
                          <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                            {stage.badge}
                          </span>
                        </div>
                        <h2 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-50 tracking-tight">
                          {stage.title}
                        </h2>
                      </div>
                    </div>

                    <div
                      className={`font-mono text-xs px-2.5 py-1 rounded-md font-semibold transition-colors ${
                        isCurrent
                          ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-[#ffd439] border border-amber-300 dark:border-amber-500/30'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400 dark:text-zinc-500'
                      }`}
                    >
                      STAGE {stage.number}
                    </div>
                  </div>

                  {/* Verbatim Core Technical Description */}
                  <p className="text-sm sm:text-base leading-relaxed text-zinc-700 dark:text-zinc-300 font-normal">
                    {stage.description}
                  </p>

                  {/* Technical Specifications Grid */}
                  <div className="mt-6 pt-5 border-t border-zinc-100 dark:border-zinc-800/60 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {stage.techTokens.map((token, tIdx) => (
                      <div
                        key={tIdx}
                        className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/60 dark:border-zinc-800/60"
                      >
                        <div className="text-[11px] font-mono text-zinc-400 dark:text-zinc-500">
                          {token.label}
                        </div>
                        <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 mt-0.5 truncate">
                          {token.value}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
