import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateAccountSalt,
  deriveKEK,
  deriveClientPasswordHash,
  generateMVK,
  wrapMVK,
  unwrapMVK,
  base64ToBytes,
} from '../crypto/vaultCrypto.js';

// Polyfill btoa/atob for node environment
if (typeof globalThis.btoa === 'undefined') {
  globalThis.btoa = (str) => Buffer.from(str, 'binary').toString('base64');
  globalThis.atob = (b64) => Buffer.from(b64, 'base64').toString('binary');
}

// Mock localStorage / sessionStorage to verify zero persistence invariant
const storageTrap = new Map();
globalThis.localStorage = {
  setItem: (k, v) => storageTrap.set(k, v),
  getItem: (k) => storageTrap.get(k) || null,
  removeItem: (k) => storageTrap.delete(k),
  clear: () => storageTrap.clear(),
};
globalThis.sessionStorage = {
  setItem: (k, v) => storageTrap.set(k, v),
  getItem: (k) => storageTrap.get(k) || null,
  removeItem: (k) => storageTrap.delete(k),
  clear: () => storageTrap.clear(),
};

test('Zero-Knowledge Invariant: No keys or passwords ever written to storage', async () => {
  storageTrap.clear();

  const rawPassword = 'AgentMasterSecret#2026!';
  const salt = generateAccountSalt();
  const kek = await deriveKEK(rawPassword, salt);
  const clientHash = await deriveClientPasswordHash(rawPassword, salt);
  const { mvkKey, rawMvkBytes } = await generateMVK();
  const userEncryptedMVK = await wrapMVK(mvkKey, kek);
  const sessionMVK = await unwrapMVK(userEncryptedMVK, kek);

  // Assert storage is strictly empty
  assert.equal(storageTrap.size, 0, 'Storage must contain 0 keys');
  assert.equal(localStorage.getItem('mvk'), null);
  assert.equal(localStorage.getItem('kek'), null);
  assert.equal(localStorage.getItem('password'), null);
  assert.equal(sessionStorage.getItem('mvk'), null);

  // Assert unwrapped session MVK is non-extractable in memory
  assert.equal(sessionMVK.extractable, false, 'Unwrapped MVK must be non-extractable in memory');
  assert.equal(sessionMVK.algorithm.name, 'AES-KW');
});

test('Session unlock: mathematically unwrap MVK locally using accountSalt + password', async () => {
  const correctPassword = 'CorrectClassifiedPassword#99';
  const wrongPassword = 'WrongPasswordAttempt#00';
  const salt = generateAccountSalt();

  // Create initial account payload
  const correctKEK = await deriveKEK(correctPassword, salt);
  const { mvkKey } = await generateMVK();
  const userEncryptedMVK = await wrapMVK(mvkKey, correctKEK);

  // Attempt unwrap with wrong password
  const wrongKEK = await deriveKEK(wrongPassword, salt);
  await assert.rejects(
    async () => {
      await unwrapMVK(userEncryptedMVK, wrongKEK);
    },
    (err) => {
      return true; // Expected unwrap failure
    },
    'Unwrapping MVK with wrong password must throw error'
  );

  // Attempt unwrap with correct password
  const unlockedMVK = await unwrapMVK(userEncryptedMVK, correctKEK);
  assert.ok(unlockedMVK);
  assert.equal(unlockedMVK.extractable, false);
});
