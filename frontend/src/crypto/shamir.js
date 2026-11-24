/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Finite Field GF(2^8) arithmetic with irreducible polynomial x^8 + x^4 + x^3 + x + 1 (0x11b)
 */

export function gfMul(a, b) {
  let p = 0;
  let aCopy = a & 0xff;
  let bCopy = b & 0xff;
  for (let i = 0; i < 8; i++) {
    if ((bCopy & 1) !== 0) {
      p ^= aCopy;
    }
    const highBit = (aCopy & 0x80) !== 0;
    aCopy = (aCopy << 1) & 0xff;
    if (highBit) {
      aCopy ^= 0x1b; // 0x11b without 8th bit
    }
    bCopy >>= 1;
  }
  return p & 0xff;
}

export function gfInv(a) {
  const val = a & 0xff;
  if (val === 0) {
    throw new Error('Division by zero in GF(2^8)');
  }
  // a^254 mod GF(2^8)
  let res = 1;
  let base = val;
  let exp = 254;
  while (exp > 0) {
    if (exp & 1) {
      res = gfMul(res, base);
    }
    base = gfMul(base, base);
    exp >>= 1;
  }
  return res;
}

export function gfDiv(a, b) {
  if ((b & 0xff) === 0) {
    throw new Error('Division by zero in GF(2^8)');
  }
  if ((a & 0xff) === 0) {
    return 0;
  }
  return gfMul(a, gfInv(b));
}

/**
 * Utility: Convert Uint8Array to Base64 and vice versa
 */
export function bytesToBase64(bytes) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Split a 32-byte secret into 3 Shamir shares (threshold k = 2, total n = 3)
 * @param {Uint8Array} secretBytes - 32-byte MVK
 * @returns {[string, string, string]} 3 shares formatted as "1:<base64>", "2:<base64>", "3:<base64>"
 */
export function splitSecret(secretBytes) {
  if (!secretBytes || secretBytes.length !== 32) {
    throw new Error('Secret must be exactly 32 bytes');
  }

  const share1Bytes = new Uint8Array(32);
  const share2Bytes = new Uint8Array(32);
  const share3Bytes = new Uint8Array(32);

  // Generate random non-zero coefficients for degree-1 polynomial f(x) = a0 + a1 * x
  const randomCoeffs = new Uint8Array(32);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(randomCoeffs);
  } else {
    // Node environment fallback for testing
    import('node:crypto').then(c => c.randomFillSync(randomCoeffs));
  }

  for (let i = 0; i < 32; i++) {
    const a0 = secretBytes[i];
    let a1 = randomCoeffs[i];
    if (a1 === 0) a1 = 0x42; // ensure non-zero slope

    // f(1) = a0 ^ (a1 * 1)
    share1Bytes[i] = a0 ^ gfMul(a1, 1);
    // f(2) = a0 ^ (a1 * 2)
    share2Bytes[i] = a0 ^ gfMul(a1, 2);
    // f(3) = a0 ^ (a1 * 3)
    share3Bytes[i] = a0 ^ gfMul(a1, 3);
  }

  return [
    `1:${bytesToBase64(share1Bytes)}`,
    `2:${bytesToBase64(share2Bytes)}`,
    `3:${bytesToBase64(share3Bytes)}`,
  ];
}

/**
 * Reconstruct 32-byte secret from any 2 Shamir shares using Lagrange interpolation at x = 0
 * @param {string} shareStrA - e.g. "1:<base64>"
 * @param {string} shareStrB - e.g. "2:<base64>"
 * @returns {Uint8Array} Reconstructed 32-byte secret
 */
export function reconstructSecret(shareStrA, shareStrB) {
  if (!shareStrA || !shareStrB) {
    throw new Error('Both shares are required for reconstruction');
  }

  const parseShare = (str) => {
    const trimmed = str.trim();
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) {
      throw new Error(`Invalid share format. Expected "index:base64", got "${trimmed}"`);
    }
    const x = parseInt(trimmed.slice(0, colonIdx), 10);
    if (isNaN(x) || x < 1 || x > 255) {
      throw new Error(`Invalid share coordinate x: ${trimmed.slice(0, colonIdx)}`);
    }
    const b64 = trimmed.slice(colonIdx + 1).trim();
    const bytes = base64ToBytes(b64);
    if (bytes.length !== 32) {
      throw new Error(`Invalid share payload length: ${bytes.length} bytes (expected 32)`);
    }
    return { x, bytes };
  };

  const s1 = parseShare(shareStrA);
  const s2 = parseShare(shareStrB);

  if (s1.x === s2.x) {
    throw new Error('Cannot reconstruct secret from duplicate share coordinates');
  }

  const x1 = s1.x;
  const x2 = s2.x;
  const y1 = s1.bytes;
  const y2 = s2.bytes;

  // Lagrange basis polynomials evaluated at x = 0:
  // L1(0) = (0 - x2) / (x1 - x2) = x2 / (x1 ^ x2) in GF(2^8)
  // L2(0) = (0 - x1) / (x2 - x1) = x1 / (x1 ^ x2) in GF(2^8)
  const deltaX = x1 ^ x2;
  const l1 = gfDiv(x2, deltaX);
  const l2 = gfDiv(x1, deltaX);

  const secret = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    secret[i] = gfMul(y1[i], l1) ^ gfMul(y2[i], l2);
  }

  return secret;
}
