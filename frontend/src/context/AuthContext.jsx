/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import {
  deriveKEK,
  deriveClientPasswordHash,
  unwrapMVK,
} from '../crypto/vaultCrypto.js';
import * as api from '../api/apiClient.js';

export const AuthContext = createContext(null);

const DEFAULT_IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes

/**
 * AuthProvider: Zero-Knowledge Session & Volatile MVK Context Provider
 *
 * Requirements & Invariants:
 * 1. Zero Persistence:
 *    The Master Vault Key (MVK), KEK, and raw passwords must NEVER be saved
 *    to localStorage, sessionStorage, or IndexedDB.
 * 2. Secure Volatile MVK Store:
 *    The unwrapped MVK exists strictly as an in-memory CryptoKey in React state.
 *    Once unwrapped, it is non-extractable (extractable: false).
 * 3. Boot Verification via /api/auth/me:
 *    On application boot, verifyUserSession() verifies the user's HttpOnly session
 *    via /api/auth/me (with fallback to /api/v1/user/me).
 * 4. Memory Cleanup on Logout or Idle:
 *    MVK is cleared from state on explicit logout, application idle time (15 minutes),
 *    or window unload.
 */
export function AuthProvider({ children, idleTimeoutMs = DEFAULT_IDLE_TIMEOUT_MS }) {
  // User profile from backend (email, accountSalt, userEncryptedMVK, etc.)
  const [user, setUser] = useState(null);

  // Volatile in-memory Master Vault Key (CryptoKey | null)
  const [mvk, setMvk] = useState(null);

  // Authentication boot loading status
  const [isLoading, setIsLoading] = useState(true);

  // Lock status (true when session is valid but MVK has been purged from RAM)
  const [isLocked, setIsLocked] = useState(false);

  // Idle timeout timer ref
  const idleTimerRef = useRef(null);

  /**
   * Clears the session entirely and wipes MVK from memory.
   */
  const clearSession = useCallback(() => {
    setMvk(null);
    setUser(null);
    setIsLocked(false);

    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  }, []);

  /**
   * Explicit user logout: calls server logout and purges volatile MVK from RAM.
   */
  const logout = useCallback(async () => {
    try {
      await api.logoutUser();
    } catch (err) {
      // Continue wiping local memory regardless of network status
    } finally {
      clearSession();
    }
  }, [clearSession]);

  /**
   * Lock vault: wipes MVK from RAM while maintaining user profile in state.
   */
  const lockVault = useCallback(() => {
    setMvk(null);
    setIsLocked(true);
  }, []);

  /**
   * Resets the inactivity timer. If idle for `idleTimeoutMs`, purges MVK from RAM.
   */
  const resetIdleTimer = useCallback(() => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
    }

    idleTimerRef.current = setTimeout(() => {
      if (mvk) {
        console.warn('🔒 Idle timeout reached. Wiping MVK from volatile memory.');
        setMvk(null);
        setIsLocked(true);
      }
    }, idleTimeoutMs);
  }, [mvk, idleTimeoutMs]);

  // Track global user interactions to refresh inactivity timer
  useEffect(() => {
    const events = ['mousedown', 'keydown', 'scroll', 'touchstart', 'mousemove'];
    const handleActivity = () => resetIdleTimer();

    events.forEach((ev) => window.addEventListener(ev, handleActivity, { passive: true }));
    resetIdleTimer();

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, handleActivity));
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [resetIdleTimer]);

  // Clean memory on window unload
  useEffect(() => {
    const handleBeforeUnload = () => {
      setMvk(null);
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  /**
   * Verify the user via /api/auth/me during app boot or session recheck.
   */
  const verifyUserSession = useCallback(async () => {
    setIsLoading(true);
    try {
      // 1. Directly attempt /api/auth/me with HttpOnly credentials
      let verifiedUser = null;
      try {
        const res = await fetch('/api/auth/me', {
          method: 'GET',
          credentials: 'include',
          headers: { Accept: 'application/json' },
        });

        if (res.ok) {
          const json = await res.json();
          verifiedUser = json.data?.user || json.user || json;
        }
      } catch (authErr) {
        // Fallback attempt
      }

      // 2. If /api/auth/me did not return user, check /api/v1/user/me
      if (!verifiedUser) {
        verifiedUser = await api.getCurrentUser();
      }

      if (verifiedUser && verifiedUser.email) {
        setUser(verifiedUser);
        // Valid HttpOnly session, but MVK is null in fresh RAM -> Vault Locked
        setMvk(null);
        setIsLocked(true);
        return verifiedUser;
      } else {
        setUser(null);
        setMvk(null);
        setIsLocked(false);
        return null;
      }
    } catch (err) {
      setUser(null);
      setMvk(null);
      setIsLocked(false);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Run user verification via /api/auth/me on app boot
  useEffect(() => {
    verifyUserSession();
  }, [verifyUserSession]);

  /**
   * Unlock Vault with Master Password:
   * Locally derives KEK from password + user.accountSalt, then unwraps userEncryptedMVK.
   */
  const unlockVault = async (password) => {
    if (!user || !user.accountSalt || !user.userEncryptedMVK) {
      throw new Error('No active user session to unlock.');
    }

    try {
      const kek = await deriveKEK(password, user.accountSalt);
      const unwrappedMvkKey = await unwrapMVK(user.userEncryptedMVK, kek);
      setMvk(unwrappedMvkKey);
      setIsLocked(false);
      return { success: true };
    } catch (err) {
      return { success: false, error: 'Incorrect Master Password. Key unwrap failed.' };
    }
  };

  /**
   * Cryptographic Login:
   * 1. GET /api/v1/user/salt?email=...
   * 2. Derive KEK and clientPasswordHash locally via PBKDF2
   * 3. POST /api/v1/user/login with clientPasswordHash
   * 4. Unwrap userEncryptedMVK into volatile RAM with extractable: false
   */
  const login = async (email, password) => {
    const accountSalt = await api.getAccountSalt(email);
    if (!accountSalt) {
      throw new Error('Account salt not found.');
    }

    const kek = await deriveKEK(password, accountSalt);
    const clientPasswordHash = await deriveClientPasswordHash(password, accountSalt);

    const loggedInUser = await api.loginUser({
      email,
      clientPasswordHash,
    });

    const unwrappedMvkKey = await unwrapMVK(loggedInUser.userEncryptedMVK, kek);

    setUser(loggedInUser);
    setMvk(unwrappedMvkKey);
    setIsLocked(false);
    return loggedInUser;
  };

  const contextValue = {
    // User & Authentication Status
    user,
    setUser,
    isAuthenticated: Boolean(user),
    isLoading,

    // Volatile In-Memory MVK Store
    mvk,
    setMvk,
    isVaultUnlocked: Boolean(mvk),
    isVaultLocked: isLocked || Boolean(user && !mvk),
    isLocked,
    setIsLocked,

    // Methods
    verifyUser: verifyUserSession,
    verifyUserSession,
    login,
    unlockVault,
    lockVault,
    clearSession,
    logout,
  };

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

/**
 * useAuth: Hook to consume AuthContext
 */
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default AuthProvider;
