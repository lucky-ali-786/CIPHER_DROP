/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  Shield,
  Lock,
  Unlock,
  KeyRound,
  RefreshCw,
  LogOut,
  Sun,
  Moon,
  Monitor,
  Check,
  ChevronDown,
  Layers,
  LayoutDashboard,
  ShieldCheck,
  Headphones,
  Linkedin,
} from 'lucide-react';
import { useVault } from '../context/VaultContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';

export default function Navbar({
  onOpenRotateModal,
  onOpenRecoveryKit,
  onNavigateAuth,
  onToggleFlow,
  showFlow = false,
  onOpenPrivacyPolicy,
  onOpenContact,
  onPromptLogout,
}) {
  const { user, isVaultUnlocked, lockVault, logout } = useVault();
  const { themeMode, setThemeMode, resolvedTheme, isDark, systemIsDark } = useTheme();

  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const themeMenuRef = useRef(null);

  // Close theme dropdown on outside click or Esc
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target)) {
        setIsThemeMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsThemeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const scrollToSection = (id) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleSignOutClick = () => {
    if (onPromptLogout) {
      onPromptLogout();
    } else {
      logout();
    }
  };

  return (
    <header className="border-b border-zinc-200 dark:border-zinc-800/80 bg-white/95 dark:bg-[#09090b]/95 backdrop-blur-md sticky top-0 z-40 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-6">
        {/* Brand Zone */}
        <div className="flex items-center gap-4 sm:gap-6">
          <a
            href="#architecture"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('architecture');
            }}
            className="flex items-center gap-2.5 text-zinc-900 dark:text-zinc-50 font-bold text-base tracking-tight shrink-0 group"
          >
            <div className="relative h-8 w-8 rounded-lg bg-zinc-900 dark:bg-zinc-900 p-0.5 border border-amber-500/40 flex items-center justify-center shrink-0 shadow-sm transition-transform group-hover:scale-105 duration-150">
              <img
                src="/assets/aistudio/image_0293333b.png"
                alt="CipherDrop Brand Shield"
                className="h-full w-full object-contain"
              />
            </div>
            <span className="font-extrabold tracking-tight bg-gradient-to-r from-zinc-900 via-amber-700 to-amber-600 dark:from-zinc-100 dark:via-amber-200 dark:to-amber-400 bg-clip-text text-transparent">
              CipherDrop
            </span>
          </a>

          {/* Privacy Link in Header */}
          {onOpenPrivacyPolicy && (
            <button
              type="button"
              onClick={onOpenPrivacyPolicy}
              className="hidden md:inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-amber-600 dark:text-zinc-400 dark:hover:text-amber-400 transition-colors cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Privacy Policy</span>
            </button>
          )}

          {onOpenContact && (
            <button
              type="button"
              onClick={onOpenContact}
              className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-amber-600 dark:text-zinc-400 dark:hover:text-amber-400 transition-colors cursor-pointer"
            >
              <Headphones className="h-3.5 w-3.5" />
              <span>Contact & Support</span>
            </button>
          )}
        </div>

        {/* Right Zone: Controls, Theme Switcher, Account / Auth */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {user ? (
            <>
              {/* Vault State Indicator */}
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  isVaultUnlocked
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60'
                    : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60'
                }`}
              >
                {isVaultUnlocked ? (
                  <>
                    <Unlock className="h-3 w-3" />
                    <span className="hidden sm:inline">Unlocked</span>
                  </>
                ) : (
                  <>
                    <Lock className="h-3 w-3" />
                    <span className="hidden sm:inline">Locked</span>
                  </>
                )}
              </div>

              {/* Lock Vault */}
              {isVaultUnlocked && (
                <button
                  type="button"
                  onClick={lockVault}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 text-xs font-medium transition-colors cursor-pointer"
                  title="Lock Vault"
                >
                  <Lock className="h-3.5 w-3.5 text-amber-500" />
                  <span className="hidden lg:inline">Lock Vault</span>
                </button>
              )}

              {/* Recovery Kit Modal Trigger */}
              <button
                type="button"
                onClick={onOpenRecoveryKit}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 text-xs font-medium transition-colors cursor-pointer"
                title="View Recovery Shares"
              >
                <KeyRound className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                <span className="hidden sm:inline">Recovery Kit</span>
              </button>

              {/* Password Rotation Trigger */}
              <button
                type="button"
                onClick={onOpenRotateModal}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 text-xs font-medium transition-colors cursor-pointer"
                title="Rotate Master Password"
              >
                <RefreshCw className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
                <span className="hidden md:inline">Password</span>
              </button>

              {/* View Architecture Flow Toggle */}
              {onToggleFlow && (
                <button
                  type="button"
                  onClick={onToggleFlow}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    showFlow
                      ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-500/40'
                      : 'bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                  }`}
                  title={showFlow ? 'Return to Vault' : 'View Architecture Flow'}
                >
                  {showFlow ? (
                    <>
                      <LayoutDashboard className="h-3.5 w-3.5 text-amber-400" />
                      <span className="hidden lg:inline">Vault</span>
                    </>
                  ) : (
                    <>
                      <Layers className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
                      <span className="hidden lg:inline">Architecture</span>
                    </>
                  )}
                </button>
              )}
            </>
          ) : (
            /* Log In and Sign Up Buttons */
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (onNavigateAuth) {
                    onNavigateAuth('login');
                  } else {
                    scrollToSection('vault');
                  }
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 border border-transparent hover:border-zinc-200 dark:hover:border-zinc-800 transition-colors cursor-pointer"
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onNavigateAuth) {
                    onNavigateAuth('register');
                  } else {
                    scrollToSection('vault');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 dark:bg-amber-500 dark:hover:bg-amber-400 text-zinc-950 text-xs font-bold shadow-md shadow-amber-500/20 transition-all cursor-pointer"
              >
                <span>Sign Up</span>
              </button>
            </div>
          )}

          {/* LinkedIn Profile Icon */}
          <a
            href="https://www.linkedin.com/in/lucky-ali-82b499331/"
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 sm:p-2 rounded-lg text-zinc-500 hover:text-sky-600 dark:text-zinc-400 dark:hover:text-sky-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 border border-transparent hover:border-zinc-200 dark:hover:border-zinc-800 transition-colors cursor-pointer"
            title="Lucky Ali on LinkedIn"
            aria-label="Lucky Ali LinkedIn Profile"
          >
            <Linkedin className="h-4 w-4" />
          </a>

          {/* System-Aware Theme Switcher with Dropdown Menu */}
          <div className="relative" ref={themeMenuRef}>
            <button
              type="button"
              onClick={() => setIsThemeMenuOpen((prev) => !prev)}
              className="flex items-center gap-1.5 p-1.5 sm:px-2 sm:py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 transition-colors cursor-pointer text-xs"
              aria-label={`Current theme: ${themeMode} (${resolvedTheme}). Click to choose theme.`}
              title={`Theme: ${themeMode === 'system' ? `System (${resolvedTheme})` : themeMode}`}
            >
              {themeMode === 'system' ? (
                <Monitor className="h-4 w-4 text-zinc-700 dark:text-amber-400" />
              ) : themeMode === 'light' ? (
                <Sun className="h-4 w-4 text-amber-500" />
              ) : (
                <Moon className="h-4 w-4 text-amber-400" />
              )}
              <ChevronDown className="h-3 w-3 text-zinc-400 hidden sm:inline" />
            </button>

            {/* Theme Selection Menu */}
            {isThemeMenuOpen && (
              <div className="absolute right-0 mt-2 w-44 rounded-xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 shadow-xl py-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                <div className="px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-zinc-400 dark:text-zinc-500 border-b border-zinc-100 dark:border-zinc-800/80 mb-1">
                  Theme Preference
                </div>

                {/* System / OS Preference Option */}
                <button
                  type="button"
                  onClick={() => {
                    setThemeMode('system');
                    setIsThemeMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-1.5 text-xs transition-colors cursor-pointer text-left ${
                    themeMode === 'system'
                      ? 'bg-zinc-100 dark:bg-zinc-800/70 text-zinc-950 dark:text-amber-400 font-medium'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Monitor className="h-3.5 w-3.5" />
                    <div>
                      <div>System</div>
                      <div className="text-[10px] text-zinc-400 dark:text-zinc-500">
                        Auto ({systemIsDark ? 'Dark' : 'Light'})
                      </div>
                    </div>
                  </div>
                  {themeMode === 'system' && (
                    <Check className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                  )}
                </button>

                {/* Light Mode Option */}
                <button
                  type="button"
                  onClick={() => {
                    setThemeMode('light');
                    setIsThemeMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-1.5 text-xs transition-colors cursor-pointer text-left ${
                    themeMode === 'light'
                      ? 'bg-zinc-100 dark:bg-zinc-800/70 text-zinc-950 dark:text-amber-400 font-medium'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Sun className="h-3.5 w-3.5 text-amber-500" />
                    <span>Light</span>
                  </div>
                  {themeMode === 'light' && (
                    <Check className="h-3.5 w-3.5 text-zinc-900 dark:text-amber-400" />
                  )}
                </button>

                {/* Dark Mode Option */}
                <button
                  type="button"
                  onClick={() => {
                    setThemeMode('dark');
                    setIsThemeMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-1.5 text-xs transition-colors cursor-pointer text-left ${
                    themeMode === 'dark'
                      ? 'bg-zinc-100 dark:bg-zinc-800/70 text-zinc-950 dark:text-amber-400 font-medium'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Moon className="h-3.5 w-3.5 text-amber-400" />
                    <span>Dark</span>
                  </div>
                  {themeMode === 'dark' && (
                    <Check className="h-3.5 w-3.5 text-zinc-900 dark:text-amber-400" />
                  )}
                </button>
              </div>
            )}
          </div>

          {/* User Email & Sign Out (Triggers Confirmation Modal) */}
          {user && (
            <div className="flex items-center gap-2 pl-1 sm:pl-2 border-l border-zinc-200 dark:border-zinc-800">
              <span className="text-xs text-zinc-600 dark:text-zinc-400 max-w-[120px] truncate hidden xl:inline">
                {user.email}
              </span>
              <button
                type="button"
                onClick={handleSignOutClick}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-zinc-600 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 border border-zinc-200 dark:border-zinc-800 text-xs font-medium transition-colors cursor-pointer"
                title={`Sign out (${user.email})`}
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
