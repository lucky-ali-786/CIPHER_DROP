/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { bytesToBase64, base64ToBytes, splitSecret, reconstructSecret } from './shamir.js';

export { bytesToBase64, base64ToBytes, splitSecret, reconstructSecret };

/**
 * Convert an ArrayBuffer or Uint8Array to a hex string
 */
export function bytesToHex(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return Array.from(u8)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Safe reference to WebCrypto API (browser window.crypto or node globalThis.crypto)
 */
function getCrypto() {
  if (typeof window !== 'undefined' && window.crypto) return window.crypto;
  if (typeof globalThis !== 'undefined' && globalThis.crypto) return globalThis.crypto;
  throw new Error('WebCrypto API not available in current environment');
}

/**
 * Generate a random 16-byte account salt (Base64 string)
 */
export function generateAccountSalt() {
  const salt = new Uint8Array(16);
  getCrypto().getRandomValues(salt);
  return bytesToBase64(salt);
}

/**
 * Import raw password string as a PBKDF2 base key
 */
async function importPasswordKey(rawPassword) {
  const enc = new TextEncoder();
  return getCrypto().subtle.importKey(
    'raw',
    enc.encode(rawPassword),
    { name: 'PBKDF2' },
    false,
    ['deriveKey', 'deriveBits']
  );
}

/**
 * Derive 256-bit Key Encryption Key (KEK) using PBKDF2 + AES-KW
 * Usages: ['wrapKey', 'unwrapKey'], extractable: false
 */
export async function deriveKEK(rawPassword, accountSaltBase64) {
  const passwordKey = await importPasswordKey(rawPassword);
  const saltBytes = base64ToBytes(accountSaltBase64);

  return getCrypto().subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 100000,
      hash: 'SHA-256',
    },
    passwordKey,
    { name: 'AES-KW', length: 256 },
    false,
    ['wrapKey', 'unwrapKey']
  );
}

/**
 * Derive 256-bit API Authentication Hash (clientPasswordHash)
 * Domain separated via salt + "-auth"
 */
export async function deriveClientPasswordHash(rawPassword, accountSaltBase64) {
  const passwordKey = await importPasswordKey(rawPassword);
  const enc = new TextEncoder();
  const domainSalt = enc.encode(accountSaltBase64 + '-auth');

  const bits = await getCrypto().subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: domainSalt,
      iterations: 100000,
      hash: 'SHA-256',
    },
    passwordKey,
    256
  );

  return bytesToHex(new Uint8Array(bits));
}

/**
 * Generate random 256-bit Master Vault Key (MVK)
 * Extractable temporarily at registration for Shamir splitting and KEK wrapping
 */
export async function generateMVK() {
  const mvkKey = await getCrypto().subtle.generateKey(
    { name: 'AES-KW', length: 256 },
    true, // extractable temporarily
    ['wrapKey', 'unwrapKey']
  );

  const rawMvkBuffer = await getCrypto().subtle.exportKey('raw', mvkKey);
  const rawMvkBytes = new Uint8Array(rawMvkBuffer);

  return { mvkKey, rawMvkBytes };
}

/**
 * Wrap MVK with KEK via AES-KW -> Base64 string
 */
export async function wrapMVK(mvkKey, kekKey) {
  const wrappedBuffer = await getCrypto().subtle.wrapKey(
    'raw',
    mvkKey,
    kekKey,
    { name: 'AES-KW' }
  );
  return bytesToBase64(new Uint8Array(wrappedBuffer));
}

/**
 * Unwrap userEncryptedMVK using derived KEK
 * Once unwrapped, extractable: false in React memory!
 */
export async function unwrapMVK(userEncryptedMVKBase64, kekKey) {
  const encryptedBytes = base64ToBytes(userEncryptedMVKBase64);
  return getCrypto().subtle.unwrapKey(
    'raw',
    encryptedBytes,
    kekKey,
    { name: 'AES-KW' },
    { name: 'AES-KW', length: 256 },
    false, // strictly non-extractable in memory!
    ['wrapKey', 'unwrapKey']
  );
}

/**
 * Import reconstructed raw MVK bytes as a temporary AES-KW key for re-wrapping
 */
export async function importMVKForRotation(rawMvkBytes) {
  return getCrypto().subtle.importKey(
    'raw',
    rawMvkBytes,
    { name: 'AES-KW', length: 256 },
    true,
    ['wrapKey', 'unwrapKey']
  );
}

/**
 * Parse PEM / SPKI RSA Public Key from Worker
 */
export async function importWorkerPublicKey(pemString) {
  const cleanPem = pemString
    .replace(/-----BEGIN (?:RSA )?PUBLIC KEY-----/g, '')
    .replace(/-----END (?:RSA )?PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '');

  const spkiBytes = base64ToBytes(cleanPem);
  return getCrypto().subtle.importKey(
    'spki',
    spkiBytes,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt']
  );
}

/**
 * Encrypt a file buffer with AES-256-GCM + DEK, then dual-wrap DEK:
 * 1. userEncryptedDEK: wrapped with User's MVK via AES-KW
 * 2. workerEncryptedDEK: wrapped with Threat Worker's RSA-OAEP public key
 */
export async function encryptAndDualWrapFile(fileArrayBuffer, mvkKey, workerRsaPublicKey) {
  // 1. Generate ephemeral 256-bit DEK
  const dek = await getCrypto().subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true, // extractable temporarily to wrap
    ['encrypt', 'decrypt']
  );

  // 2. Random 12-byte IV for AES-GCM
  const iv = new Uint8Array(12);
  getCrypto().getRandomValues(iv);

  // 3. Encrypt file with AES-GCM (128-bit tag automatically appended by WebCrypto)
  const encryptedArrayBuffer = await getCrypto().subtle.encrypt(
    { name: 'AES-GCM', iv, tagLength: 128 },
    dek,
    fileArrayBuffer
  );

  // 4. Wrap #1: DEK wrapped by User MVK (AES-KW)
  const userWrappedDEKBuffer = await getCrypto().subtle.wrapKey(
    'raw',
    dek,
    mvkKey,
    { name: 'AES-KW' }
  );
  const userEncryptedDEK = bytesToBase64(new Uint8Array(userWrappedDEKBuffer));

  // 5. Wrap #2: DEK wrapped by Threat Worker RSA-OAEP Public Key
  const rawDekBuffer = await getCrypto().subtle.exportKey('raw', dek);
  const rawDekBytes = new Uint8Array(rawDekBuffer);

  const workerWrappedBuffer = await getCrypto().subtle.encrypt(
    { name: 'RSA-OAEP' },
    workerRsaPublicKey,
    rawDekBytes
  );
  const workerEncryptedDEK = bytesToBase64(new Uint8Array(workerWrappedBuffer));

  // 6. Security Hygiene: Zero out raw DEK bytes from memory immediately
  rawDekBytes.fill(0);

  return {
    encryptedArrayBuffer,
    ivBase64: bytesToBase64(iv),
    userEncryptedDEK,
    workerEncryptedDEK,
  };
}

/**
 * Single-file on-demand decryption using User's MVK
 */
export async function unwrapAndDecryptFile(encryptedArrayBuffer, ivBase64, userEncryptedDEKBase64, mvkKey) {
  const ivBytes = base64ToBytes(ivBase64);
  const wrappedDekBytes = base64ToBytes(userEncryptedDEKBase64);

  // 1. Unwrap DEK with MVK (AES-KW -> AES-GCM)
  const dek = await getCrypto().subtle.unwrapKey(
    'raw',
    wrappedDekBytes,
    mvkKey,
    { name: 'AES-KW' },
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );

  // 2. Decrypt AES-GCM ciphertext stream
  const decryptedArrayBuffer = await getCrypto().subtle.decrypt(
    { name: 'AES-GCM', iv: ivBytes, tagLength: 128 },
    dek,
    encryptedArrayBuffer
  );

  return decryptedArrayBuffer;
}
