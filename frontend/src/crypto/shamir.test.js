import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { gfMul, gfInv, gfDiv, splitSecret, reconstructSecret } from './shamir.js';

test('GF(2^8) field multiplication and inverse consistency', () => {
  for (let a = 1; a < 256; a++) {
    const inv = gfInv(a);
    const prod = gfMul(a, inv);
    assert.equal(prod, 1, `gfMul(${a}, inv) must equal 1`);
  }
});

test('GF(2^8) division consistency', () => {
  for (let i = 1; i < 20; i++) {
    const a = (i * 13) % 255 + 1;
    const b = (i * 37) % 255 + 1;
    const q = gfDiv(a, b);
    const checked = gfMul(q, b);
    assert.equal(checked, a);
  }
});

test('Shamir (2,3) Secret Sharing reconstructs original 32-byte MVK from any pair of shares', () => {
  const originalSecret = new Uint8Array(randomBytes(32));
  const [s1, s2, s3] = splitSecret(originalSecret);

  assert.ok(s1.startsWith('1:'));
  assert.ok(s2.startsWith('2:'));
  assert.ok(s3.startsWith('3:'));

  // Test pair (Share 1, Share 2)
  const rec12 = reconstructSecret(s1, s2);
  assert.deepEqual(rec12, originalSecret, 'Reconstruction from s1 + s2 failed');

  // Test pair (Share 1, Share 3)
  const rec13 = reconstructSecret(s1, s3);
  assert.deepEqual(rec13, originalSecret, 'Reconstruction from s1 + s3 failed');

  // Test pair (Share 2, Share 3)
  const rec23 = reconstructSecret(s2, s3);
  assert.deepEqual(rec23, originalSecret, 'Reconstruction from s2 + s3 failed');
});

test('Shamir rejects duplicate shares or invalid format', () => {
  const originalSecret = new Uint8Array(32).fill(7);
  const [s1] = splitSecret(originalSecret);

  assert.throws(() => reconstructSecret(s1, s1), /duplicate share coordinates/);
  assert.throws(() => reconstructSecret('invalid_share', s1), /Invalid share format/);
});
