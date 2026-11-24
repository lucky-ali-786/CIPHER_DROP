/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import {
  generateAccountSalt,
  deriveKEK,
  deriveClientPasswordHash,
  generateMVK,
  wrapMVK,
  unwrapMVK,
  splitSecret,
  importMVKForRotation,
  base64ToBytes,
} from '../crypto/vaultCrypto.js';
import * as api from '../api/apiClient.js';

const VaultContext = createContext(null);

/**
 * VaultProvider: Zero-Knowledge Authentication & Session Context Provider
 * 
 * Strict Invariants:
 * 1. Zero Persistence: Neither raw passwords, KEK, MVK, nor DEKs are EVER written
 *    to localStorage, sessionStorage, or IndexedDB.
 * 2. Volatile RAM Residency: The unwrapped Master Vault Key (MVK) is stored strictly
 *    in React volatile state (`mvk`). Once unwrapped, it is non-extractable (`extractable: false`).
 * 3. Session Re-unlock: On page refresh, the user's HttpOnly cookie validates the session
 *    via GET /api/v1/user/me. Because RAM is flushed, `mvk` resets to `null` (Vault Locked),
 *    requiring a local password re-entry to derive KEK and unwrap MVK without calling /login again.
 * 4. Automatic Inactivity Wipe: After 15 minutes without user activity, `mvk` is cleared from RAM.
 */
export function VaultProvider({ children }) {
  // User profile returned by server (email, accountSalt, userEncryptedMVK, etc.)
  const [user, setUser] = useState(null);

  // Volatile in-memory Master Vault Key (CryptoKey | null)
  const [mvk, setMvk] = useState(null);

  // Authentication and initialization flags
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isLockModalOpen, setIsLockModalOpen] = useState(false);
  const [pendingRecoveryKit, setPendingRecoveryKit] = useState(null);

  // 15-minute inactivity timer
  const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000;
  const activityTimerRef = useRef(null);

  const resetInactivityTimer = useCallback(() => {
    if (activityTimerRef.current) clearTimeout(activityTimerRef.current);

    activityTimerRef.current = setTimeout(() => {
      if (mvk) {
        // Zero-knowledge wipe on idle timeout
        setMvk(null);
        setIsLockModalOpen(true);
      }
    }, INACTIVITY_TIMEOUT_MS);
  }, [mvk, INACTIVITY_TIMEOUT_MS]);

  // Track global user interactions to refresh inactivity timer
  useEffect(() => {
    const events = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    const handleActivity = () => resetInactivityTimer();

    events.forEach((ev) => window.addEventListener(ev, handleActivity, { passive: true }));
    resetInactivityTimer();

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, handleActivity));
      if (activityTimerRef.current) clearTimeout(activityTimerRef.current);
    };
  }, [resetInactivityTimer]);

  // Clean memory on window unload
  useEffect(() => {
    const handleUnload = () => {
      setMvk(null);
    };
    window.addEventListener('beforeunload', handleUnload);
    return () => window.removeEventListener('beforeunload', handleUnload);
  }, []);

  // Check existing session on mount (/api/v1/user/me)
  useEffect(() => {
    async function checkSession() {
      try {
        const currentUser = await api.getCurrentUser();
        if (currentUser) {
          setUser(currentUser);
          // HttpOnly session valid, but MVK is null in RAM -> vault locked state
          setMvk(null);
          setIsLockModalOpen(true);
        }
      } catch (err) {
        setUser(null);
        setMvk(null);
      } finally {
        setIsLoadingAuth(false);
      }
    }
    checkSession();
  }, []);

  /**
   * Unlock Vault with Master Password without server login call.
   * Derives KEK locally from password + user.accountSalt, then unwraps userEncryptedMVK.
   */
  const unlockVaultWithPassword = async (password) => {
    if (!user || !user.accountSalt || !user.userEncryptedMVK) {
      throw new Error('No active vault session found.');
    }

    try {
      const kek = await deriveKEK(password, user.accountSalt);
      const unwrappedMvkKey = await unwrapMVK(user.userEncryptedMVK, kek);
      setMvk(unwrappedMvkKey);
      setIsLockModalOpen(false);
      return { success: true };
    } catch (err) {
      return { success: false, error: 'Incorrect Master Password. Key unwrap failed.' };
    }
  };

  /**
   * Explicitly locks the vault: immediately wipes MVK from RAM.
   */
  const lockVault = () => {
    setMvk(null);
    setIsLockModalOpen(true);
  };

  /**
   * Login flow:
   * 1. GET /api/v1/user/salt?email=...
   * 2. Locally derive KEK (AES-KW) & clientPasswordHash (PBKDF2)
   * 3. POST /api/v1/user/login with clientPasswordHash
   * 4. Locally unwrap userEncryptedMVK into volatile memory with extractable: false
   */
  const login = async (email, password) => {
    const cleanEmail = (email || '').trim().toLowerCase();
    const accountSalt = await api.getAccountSalt(cleanEmail);
    if (!accountSalt) {
      const notFoundErr = new Error(`No account found for "${cleanEmail}". Please sign up first.`);
      notFoundErr.code = 'USER_NOT_FOUND';
      notFoundErr.email = cleanEmail;
      throw notFoundErr;
    }

    const kek = await deriveKEK(password, accountSalt);
    const clientPasswordHash = await deriveClientPasswordHash(password, accountSalt);

    const loggedInUser = await api.loginUser({
      email: cleanEmail,
      clientPasswordHash,
    });

    try {
      const unwrappedMvkKey = await unwrapMVK(loggedInUser.userEncryptedMVK, kek);
      setUser(loggedInUser);
      setMvk(unwrappedMvkKey);
      setIsLockModalOpen(false);
      return loggedInUser;
    } catch (err) {
      const credErr = new Error('Incorrect master password. Master vault key unwrap failed.');
      credErr.code = 'INVALID_CREDENTIALS';
      throw credErr;
    }
  };

  /**
   * Registration Step 1: Locally derive salt, KEK, clientPasswordHash, MVK, Shamir shares
   */
  const registerStep1 = async ({ email, password, emergencyContactEmail }) => {
    const accountSalt = generateAccountSalt();
    const kek = await deriveKEK(password, accountSalt);
    const clientPasswordHash = await deriveClientPasswordHash(password, accountSalt);

    const { mvkKey, rawMvkBytes } = await generateMVK();
    const userEncryptedMVK = await wrapMVK(mvkKey, kek);

    const [share1, share2, share3] = splitSecret(rawMvkBytes);
    rawMvkBytes.fill(0);

    const otpRes = await api.requestRegistrationOtp({
      email,
      clientPasswordHash,
      accountSalt,
      userEncryptedMVK,
      recoveryShare1: share1,
      emergencyContactEmail: emergencyContactEmail || null,
    });

    return {
      verificationToken: otpRes.verificationToken,
      intermediateState: {
        email,
        share2,
        share3,
        mvkKey,
      },
    };
  };

  /**
   * Registration Step 2: Verify 6-digit OTP & finalize vault
   */
  const registerStep2 = async (otp, verificationToken, intermediateState) => {
    const newUser = await api.registerUser({ otp, verificationToken });

    setUser(newUser);
    setMvk(intermediateState.mvkKey);
    setIsLockModalOpen(false);

    setPendingRecoveryKit({
      email: newUser.email,
      share2: intermediateState.share2,
      share3: intermediateState.share3,
      emergencyContactEmail: newUser.emergencyContactEmail,
    });

    return newUser;
  };

  /**
   * O(1) Password Rotation:
   * Re-wraps existing MVK under a new KEK and new accountSalt without re-encrypting document DEKs.
   */
  const rotateVaultPassword = async (currentPassword, newPassword) => {
    if (!user) {
      throw new Error('No active user session.');
    }

    const currentClientPasswordHash = await deriveClientPasswordHash(currentPassword, user.accountSalt);
    const oldKEK = await deriveKEK(currentPassword, user.accountSalt);

    let tempMvk;
    try {
      const encryptedMvkBytes = base64ToBytes(user.userEncryptedMVK);
      const cryptoObj = typeof window !== 'undefined' && window.crypto ? window.crypto : globalThis.crypto;
      tempMvk = await cryptoObj.subtle.unwrapKey(
        'raw',
        encryptedMvkBytes,
        oldKEK,
        { name: 'AES-KW' },
        { name: 'AES-KW', length: 256 },
        true, // extractable temporarily during re-wrap
        ['wrapKey', 'unwrapKey']
      );
    } catch (err) {
      throw new Error('Current password verification failed. Could not unwrap MVK.');
    }

    const newAccountSalt = generateAccountSalt();
    const newKEK = await deriveKEK(newPassword, newAccountSalt);
    const newClientPasswordHash = await deriveClientPasswordHash(newPassword, newAccountSalt);

    const newUserEncryptedMVK = await wrapMVK(tempMvk, newKEK);

    await api.rotatePassword({
      currentClientPasswordHash,
      newClientPasswordHash,
      newAccountSalt,
      newUserEncryptedMVK,
    });

    const newSessionMvk = await unwrapMVK(newUserEncryptedMVK, newKEK);
    setMvk(newSessionMvk);

    setUser((prev) => ({
      ...prev,
      accountSalt: newAccountSalt,
      userEncryptedMVK: newUserEncryptedMVK,
    }));

    return true;
  };

  /**
   * Logout: clears server-side HttpOnly cookie and purges all user & key state from memory.
   */
  const logout = async () => {
    try {
      await api.logoutUser();
    } catch (e) {
      // ignore
    }
    setUser(null);
    setMvk(null);
    setIsLockModalOpen(false);
    setPendingRecoveryKit(null);
  };

  const value = {
    // Session & User
    user,
    isAuthenticated: Boolean(user),

    // Volatile Key State (MVK strictly in RAM)
    mvk,
    isVaultUnlocked: Boolean(mvk),
    isVaultLocked: Boolean(user && !mvk),

    // Status flags
    isLoading: isLoadingAuth,
    isLoadingAuth,
    isLockModalOpen,
    setIsLockModalOpen,
    pendingRecoveryKit,
    setPendingRecoveryKit,

    // Actions
    login,
    registerStep1,
    registerStep2,
    unlockVault: unlockVaultWithPassword,
    unlockVaultWithPassword,
    lockVault,
    rotateVaultPassword,
    logout,
  };

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

export function useVault() {
  const context = useContext(VaultContext);
  if (!context) {
    throw new Error('useVault must be used within a VaultProvider');
  }
  return context;
}
