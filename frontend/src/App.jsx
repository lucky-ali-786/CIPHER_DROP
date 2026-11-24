/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { VaultProvider, useVault } from './context/VaultContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { ToastProvider, useToast } from './context/ToastContext.jsx';
import Navbar from './components/Navbar.jsx';
import ArchitecturePipeline from './components/ArchitecturePipeline.jsx';
import Footer from './components/Footer.jsx';
import VaultLockModal from './components/VaultLockModal.jsx';
import RecoveryKitModal from './components/RecoveryKitModal.jsx';
import PasswordRotationModal from './components/PasswordRotationModal.jsx';
import PrivacyPolicyModal from './components/PrivacyPolicyModal.jsx';
import SignOutConfirmModal from './components/SignOutConfirmModal.jsx';
import ContactModal from './components/ContactModal.jsx';
import AuthModal from './components/AuthModal.jsx';
import DashboardScreen from './screens/DashboardScreen.jsx';
import {
  Shield,
  Loader2,
  Lock,
  ArrowRight,
  UserPlus,
  KeyRound,
  LayoutDashboard,
  Layers,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';

function VaultApp() {
  const {
    user,
    isLoadingAuth,
    pendingRecoveryKit,
    setPendingRecoveryKit,
    setIsLockModalOpen,
    logout,
  } = useVault();
  const { toast } = useToast();

  // Modal authentication state for landing page
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState('login'); // 'login' | 'register' | 'recover'
  const [authModalEmail, setAuthModalEmail] = useState('');

  // Privacy Policy modal state
  const [isPrivacyModalOpen, setIsPrivacyModalOpen] = useState(false);

  // Contact & Support modal state
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);

  // Sign out confirmation modal state
  const [isSignOutConfirmOpen, setIsSignOutConfirmOpen] = useState(false);

  // Authenticated state: toggle between dedicated Vault and Architecture Flow preview
  const [showFlowInAuth, setShowFlowInAuth] = useState(false);

  // Other modal states
  const [isRotateModalOpen, setIsRotateModalOpen] = useState(false);
  const [activeRecoveryKitView, setActiveRecoveryKitView] = useState(null);

  const openAuthModal = (mode = 'login', prefilledEmail = '') => {
    const target = mode === 'signup' ? 'register' : mode;
    setAuthModalMode(target);
    setAuthModalEmail(prefilledEmail || '');
    setIsAuthModalOpen(true);
  };

  const handleConfirmLogout = () => {
    logout();
    toast.info('Signed out securely. Cryptographic session memory cleared');
  };

  if (isLoadingAuth) {
    return (
      <div className="min-h-screen bg-[#fafafa] dark:bg-[#09090b] flex flex-col items-center justify-center text-zinc-600 dark:text-zinc-300 transition-colors duration-200">
        <div className="h-14 w-14 rounded-2xl bg-zinc-900 dark:bg-zinc-900 border border-amber-500/40 p-1.5 flex items-center justify-center mb-4 shadow-lg shadow-amber-500/10 animate-pulse-subtle">
          <img
            src="/assets/aistudio/image_0293333b.png"
            alt="CipherDrop Brand Shield"
            className="h-full w-full object-contain"
          />
        </div>
        <div className="flex items-center gap-2 text-xs font-mono font-medium text-zinc-500 dark:text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin text-amber-500" />
          <span>Opening CipherDrop Vault...</span>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // AUTHENTICATED SCREEN (DEDICATED FULL-SCREEN VAULT PAGE)
  // When user is logged in, the pipeline flow is completely hidden by default!
  // -------------------------------------------------------------
  if (user) {
    return (
      <div className="min-h-screen bg-zinc-50/50 dark:bg-[#09090b] text-zinc-900 dark:text-zinc-100 flex flex-col transition-colors duration-200">
        {/* Authenticated Navigation Bar */}
        <Navbar
          onOpenRotateModal={() => setIsRotateModalOpen(true)}
          onOpenRecoveryKit={() => {
            setActiveRecoveryKitView({
              email: user.email,
              share2: '2:YOUR_PERSONAL_SHARE_SAVED_IN_RECOVERY_KIT',
              share3: '3:EMERGENCY_CONTACT_SHARE_FROM_REGISTRATION',
              emergencyContactEmail: user.emergencyContactEmail,
            });
          }}
          onToggleFlow={() => setShowFlowInAuth((prev) => !prev)}
          showFlow={showFlowInAuth}
          onOpenPrivacyPolicy={() => setIsPrivacyModalOpen(true)}
          onOpenContact={() => setIsContactModalOpen(true)}
          onPromptLogout={() => setIsSignOutConfirmOpen(true)}
        />

        {/* Floating banner when viewing flow in authenticated mode */}
        {showFlowInAuth && (
          <div className="sticky top-14 z-30 bg-amber-500/10 dark:bg-amber-500/15 border-b border-amber-500/30 backdrop-blur-md px-4 py-2.5">
            <div className="max-w-7xl mx-auto flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-medium">
                <Layers className="h-4 w-4 text-amber-500" />
                <span>
                  Viewing Pipeline Architecture diagram. Your zero-knowledge vault is active in memory.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowFlowInAuth(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold transition-all shadow-sm cursor-pointer"
              >
                <LayoutDashboard className="h-3 w-3" />
                <span>Return to Vault</span>
              </button>
            </div>
          </div>
        )}

        <main className="flex-1">
          {showFlowInAuth ? (
            /* Temporary preview of pipeline architecture diagram */
            <ArchitecturePipeline onJumpToVault={() => setShowFlowInAuth(false)} />
          ) : (
            /* Dedicated Full-Screen Vault Screen */
            <DashboardScreen />
          )}
        </main>

        <Footer
          onOpenPrivacyPolicy={() => setIsPrivacyModalOpen(true)}
          onOpenContact={() => setIsContactModalOpen(true)}
        />

        {/* Modals for Authenticated Users */}
        <VaultLockModal
          onNavigateToRecovery={() => {
            setIsLockModalOpen(false);
            openAuthModal('recover', user.email);
          }}
        />

        <PasswordRotationModal
          isOpen={isRotateModalOpen}
          onClose={() => setIsRotateModalOpen(false)}
        />

        {(pendingRecoveryKit || activeRecoveryKitView) && (
          <RecoveryKitModal
            kit={pendingRecoveryKit || activeRecoveryKitView}
            onClose={() => {
              setPendingRecoveryKit(null);
              setActiveRecoveryKitView(null);
            }}
          />
        )}

        {/* Sign Out Confirmation Modal */}
        <SignOutConfirmModal
          isOpen={isSignOutConfirmOpen}
          onClose={() => setIsSignOutConfirmOpen(false)}
          onConfirm={handleConfirmLogout}
        />

        {/* Privacy Policy Modal */}
        <PrivacyPolicyModal
          isOpen={isPrivacyModalOpen}
          onClose={() => setIsPrivacyModalOpen(false)}
        />

        {/* Contact & Support Modal */}
        <ContactModal
          isOpen={isContactModalOpen}
          onClose={() => setIsContactModalOpen(false)}
        />
      </div>
    );
  }

  // -------------------------------------------------------------
  // PUBLIC LANDING PAGE (UNAUTHENTICATED)
  // Shows Architecture Pipeline, Modern Navbar with Log In / Sign Up, and AuthModal
  // -------------------------------------------------------------
  return (
    <div className="min-h-screen bg-zinc-50/50 dark:bg-[#09090b] text-zinc-900 dark:text-zinc-100 flex flex-col transition-colors duration-200">
      {/* Top Navigation */}
      <Navbar
        onNavigateAuth={(mode) => openAuthModal(mode)}
        onOpenPrivacyPolicy={() => setIsPrivacyModalOpen(true)}
        onOpenContact={() => setIsContactModalOpen(true)}
      />

      <main className="flex-1">
        {/* Architecture Pipeline Flow Diagram */}
        <ArchitecturePipeline onJumpToVault={() => openAuthModal('register')} />

        {/* Modern Landing Call-to-Action Section */}
        <section className="py-20 px-4 sm:px-6 lg:px-8 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-white/60 dark:bg-[#0c0c0e]/80 relative overflow-hidden">
          {/* Subtle amber gradient halo */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[300px] bg-amber-500/10 blur-3xl pointer-events-none rounded-full" />

          <div className="max-w-4xl mx-auto text-center relative z-10">
            {/* Official Brand Shield Emblem Showcase */}
            <div className="relative mx-auto mb-6 h-24 w-24 sm:h-28 sm:w-28 rounded-3xl bg-zinc-900/90 dark:bg-zinc-900/90 p-2.5 border-2 border-amber-500/40 shadow-2xl shadow-amber-500/20 flex items-center justify-center group hover:scale-105 transition-transform duration-300">
              <div className="absolute -inset-2 rounded-3xl bg-amber-500/15 blur-xl pointer-events-none" />
              <img
                src="/assets/aistudio/image_0293333b.png"
                alt="CipherDrop Brand Shield"
                className="relative h-full w-full object-contain drop-shadow"
              />
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-amber-800 dark:text-amber-300 text-xs font-semibold mb-6">
              <ShieldCheck className="h-3.5 w-3.5 text-amber-500" />
              <span>Zero-Knowledge • Client-Side AES-256-GCM • Shamir Multi-Party</span>
            </div>

            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50 mb-4">
              Your Data. Your Keys.{' '}
              <span className="bg-gradient-to-r from-amber-600 via-amber-500 to-amber-400 bg-clip-text text-transparent">
                Zero Server Knowledge.
              </span>
            </h2>

            <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 max-w-2xl mx-auto mb-8 leading-relaxed">
              Every document is encrypted directly in your browser before transport. Our servers never receive, store, or have the mathematical capability to read your plaintext files.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={() => openAuthModal('register')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-sm tracking-wide shadow-lg shadow-amber-500/20 hover:shadow-amber-500/30 transition-all cursor-pointer group"
              >
                <UserPlus className="h-4 w-4" />
                <span>Create Encrypted Vault</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 font-semibold text-sm transition-colors cursor-pointer"
              >
                <KeyRound className="h-4 w-4 text-amber-500" />
                <span>Sign In to Existing Vault</span>
              </button>
            </div>

            {/* Quick feature checklist */}
            <div className="mt-10 pt-8 border-t border-zinc-200/60 dark:border-zinc-800/60 flex flex-wrap items-center justify-center gap-6 text-xs text-zinc-500 dark:text-zinc-400">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                <span>100% Client WebCrypto</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                <span>Shamir 2-of-3 Key Backup</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                <span>Zero Server Plaintext</span>
              </div>
              <button
                type="button"
                onClick={() => setIsPrivacyModalOpen(true)}
                className="hover:text-amber-500 transition-colors underline cursor-pointer"
              >
                Privacy & Cryptographic Policy
              </button>
              <button
                type="button"
                onClick={() => setIsContactModalOpen(true)}
                className="hover:text-amber-500 transition-colors underline cursor-pointer font-medium text-amber-600 dark:text-amber-400"
              >
                Contact & Support
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <Footer
        onOpenPrivacyPolicy={() => setIsPrivacyModalOpen(true)}
        onOpenContact={() => setIsContactModalOpen(true)}
      />

      {/* Modal Dialog for Login / Sign Up / Recovery */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        initialView={authModalMode}
        initialEmail={authModalEmail}
        onOpenPrivacyPolicy={() => setIsPrivacyModalOpen(true)}
      />

      {/* Privacy Policy Modal */}
      <PrivacyPolicyModal
        isOpen={isPrivacyModalOpen}
        onClose={() => setIsPrivacyModalOpen(false)}
      />

      {/* Contact & Support Modal */}
      <ContactModal
        isOpen={isContactModalOpen}
        onClose={() => setIsContactModalOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <VaultProvider>
          <VaultApp />
        </VaultProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
