import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import {
  generateAccountSalt,
  deriveKEK,
  deriveClientPasswordHash,
  generateMVK,
  wrapMVK,
  unwrapMVK,
  importWorkerPublicKey,
  encryptAndDualWrapFile,
  unwrapAndDecryptFile,
  splitSecret,
  reconstructSecret,
  importMVKForRotation,
} from './vaultCrypto.js';

// Polyfill btoa/atob if not in global scope for node
if (typeof globalThis.btoa === 'undefined') {
  globalThis.btoa = (str) => Buffer.from(str, 'binary').toString('base64');
  globalThis.atob = (b64) => Buffer.from(b64, 'base64').toString('binary');
}

test('PBKDF2 key derivation produces consistent KEK and clientPasswordHash', async () => {
  const password = 'SuperSecretVaultMasterKey#2026';
  const salt = generateAccountSalt();
  assert.ok(salt.length >= 20);

  const hash1 = await deriveClientPasswordHash(password, salt);
  const hash2 = await deriveClientPasswordHash(password, salt);
  assert.equal(hash1, hash2);
  assert.equal(hash1.length, 64); // 256 bits = 64 hex chars

  // KEK derivation
  const kek = await deriveKEK(password, salt);
  assert.equal(kek.algorithm.name, 'AES-KW');
  assert.equal(kek.extractable, false);
});

test('MVK lifecycle: generation, AES-KW wrapping with KEK, and unwrapping into RAM', async () => {
  const password = 'VaultPassword123!';
  const salt = generateAccountSalt();
  const kek = await deriveKEK(password, salt);

  const { mvkKey, rawMvkBytes } = await generateMVK();
  assert.equal(rawMvkBytes.length, 32);

  const userEncryptedMVK = await wrapMVK(mvkKey, kek);
  assert.ok(typeof userEncryptedMVK === 'string');

  const unwrappedMVK = await unwrapMVK(userEncryptedMVK, kek);
  assert.equal(unwrappedMVK.algorithm.name, 'AES-KW');
  assert.equal(unwrappedMVK.extractable, false);
});

test('Dual-wrapping and file encryption / decryption roundtrip', async () => {
  // 1. Generate RSA key pair for simulated threat worker
  const { publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const workerPubKey = await importWorkerPublicKey(publicKey);

  // 2. User vault keys
  const password = 'CorrectPassword999';
  const salt = generateAccountSalt();
  const kek = await deriveKEK(password, salt);
  const { mvkKey } = await generateMVK();
  const userEncryptedMVK = await wrapMVK(mvkKey, kek);
  const userMVK = await unwrapMVK(userEncryptedMVK, kek);

  // 3. File data
  const originalPlainText = 'CLASSIFIED FINANCIAL RECORDS // TOP SECRET CIPHERDROP VAULT 2026';
  const fileBuffer = new TextEncoder().encode(originalPlainText).buffer;

  // 4. Encrypt and dual-wrap
  const { encryptedArrayBuffer, ivBase64, userEncryptedDEK, workerEncryptedDEK } =
    await encryptAndDualWrapFile(fileBuffer, userMVK, workerPubKey);

  assert.ok(encryptedArrayBuffer.byteLength > fileBuffer.byteLength);
  assert.ok(ivBase64.length > 0);
  assert.ok(userEncryptedDEK.length > 0);
  assert.ok(workerEncryptedDEK.length > 0);

  // 5. Decrypt using user MVK
  const decryptedBuffer = await unwrapAndDecryptFile(
    encryptedArrayBuffer,
    ivBase64,
    userEncryptedDEK,
    userMVK
  );

  const decryptedText = new TextDecoder().decode(decryptedBuffer);
  assert.equal(decryptedText, originalPlainText);
});

test('Shamir recovery flow: reconstruct raw MVK and re-wrap with new KEK', async () => {
  const { rawMvkBytes } = await generateMVK();
  const [s1, s2, s3] = splitSecret(rawMvkBytes);

  // Simulate recovery using s1 (from backend) + s3 (from emergency contact)
  const recoveredBytes = reconstructSecret(s1, s3);
  assert.deepEqual(recoveredBytes, rawMvkBytes);

  // Re-wrap with new password
  const newPassword = 'BrandNewMasterPassword2026!';
  const newSalt = generateAccountSalt();
  const newKEK = await deriveKEK(newPassword, newSalt);

  const recoveredMVK = await importMVKForRotation(recoveredBytes);
  const newUserEncryptedMVK = await wrapMVK(recoveredMVK, newKEK);

  // Verify unwrapping works with new password
  const unlockedMVK = await unwrapMVK(newUserEncryptedMVK, newKEK);
  assert.equal(unlockedMVK.algorithm.name, 'AES-KW');
});
