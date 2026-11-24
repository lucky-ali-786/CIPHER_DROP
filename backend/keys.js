// scripts/generateKeys.js
import crypto from 'crypto';

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: {
        type: 'spki',  // Required by Browser WebCrypto importKey('spki', ...)
        format: 'pem',
    },
    privateKeyEncoding: {
        type: 'pkcs8', // Standard format for Node.js crypto.privateDecrypt
        format: 'pem',
    },
});

// Format newlines as literal \n so they fit cleanly on a single line in .env
const envPublicKey = publicKey.trim().replace(/\n/g, '\\n');
const envPrivateKey = privateKey.trim().replace(/\n/g, '\\n');

console.log('\n✅ Copy and paste these two lines into your .env file:\n');
console.log(`WORKER_RSA_PUBLIC_KEY="${envPublicKey}"\n`);
console.log(`WORKER_RSA_PRIVATE_KEY="${envPrivateKey}"\n`);