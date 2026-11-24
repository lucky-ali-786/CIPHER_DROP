# CipherDrop

**Zero-Knowledge Cryptographic Document Vault**

[![Node.js](https://img.shields.io/badge/Node.js-20+-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18+-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Replica_Set-47A248?style=flat-square&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Redis](https://img.shields.io/badge/Redis-BullMQ-DC382D?style=flat-square&logo=redis&logoColor=white)](https://redis.io/)
[![Backblaze B2](https://img.shields.io/badge/Storage-Backblaze_B2-E21E29?style=flat-square)](https://www.backblaze.com/)
[![Encryption](https://img.shields.io/badge/Crypto-AES--256--GCM%20%7C%20RSA--OAEP-F59E0B?style=flat-square)](#cryptographic-architecture)

CipherDrop is an end-to-end encrypted document storage platform engineered around strict zero-knowledge guarantees. Every file is encrypted in browser memory via the WebCrypto API before leaving the client, streamed directly to object storage with zero server-side disk or RAM buffering, and inspected for malware in an isolated ephemeral worker that permanently destroys its decryption capability immediately after scanning.

---

## Core Engineering Highlights

- **3-Tier Envelope Encryption (`KEK → MVK → DEK`):** Decouples the user's password from file ciphertext using PBKDF2-derived Key Encryption Keys (KEK), a random 256-bit Master Vault Key (MVK), and unique per-file 256-bit Document Encryption Keys (DEK) with AES-256-GCM authenticated encryption.
- **$O(1)$ Master Password Rotation:** Changing the master password only re-wraps the MVK with a newly derived KEK and updates a single `User` record—zero file re-encryption required regardless of vault size.
- **2-of-3 Shamir's Secret Sharing Recovery:** Enables zero-knowledge password recovery without server plaintext access by splitting the MVK into `index:base64` shares (Server Share 1 released via 3-minute email OTP + User Backup Share 2 + optional offline Share 3).
- **Zero-Buffer Binary Streaming:** Conditionally bypasses Express body parsers on upload routes and pipes the raw HTTP request through a Node.js `PassThrough` stream directly into Backblaze B2 via S3 multipart streaming.
- **ACID Transactions & Compensating Rollbacks:** Commits permanent `File` metadata and temporary `Outbox` scan keys atomically on a MongoDB Replica Set (`rs0`), with automatic B2 and MongoDB cleanup if Redis dispatch fails.
- **RAM-Only Threat Scanning & Zero-Knowledge Purge:** BullMQ queues only `{ outboxId, fileId }` (never key material). A standalone worker fetches the ephemeral RSA-OAEP wrapped DEK from MongoDB `Outbox`, decrypts the file strictly in volatile RAM, streams plaintext over TCP to a ClamAV daemon, deletes the `Outbox` record permanently, and zeroes out V8 memory buffers (`buffer.fill(0)`).

---

## System Architecture
![CipherDrop Architecture](./docs/architecture.png)
```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                         CLIENT BROWSER (WebCrypto API)                       │
│  Password + Salt ─► PBKDF2 ─► KEK ─► Unwraps MVK (RAM only)                  │
│  File + Random DEK + 12B IV ─► AES-256-GCM Ciphertext (with 16B Auth Tag)    │
│  Dual Wrap: DEK×MVK (userEncryptedDEK) | DEK×WorkerRSAPub (workerEncryptedDEK)│
└──────────────────────────────────┬───────────────────────────────────────────┘
                                   │ POST /api/v1/files (binary stream + x-cipher-* headers)
                                   ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                     ZERO-BUFFER API GATEWAY (Express.js)                     │
│  • Helmet, Redis-backed Rate Limiter, HttpOnly JWT Auth                      │
│  • Conditional Body Parser Bypass ─► req.pipe(PassThrough) ─► Backblaze B2   │
│  • MongoDB ACID Transaction: Creates File (PENDING) + Outbox (ephemeral key) │
│  • Direct BullMQ Dispatch: Enqueues ONLY { outboxId, fileId }                │
└──────────────┬───────────────────────────────────────┬───────────────────────┘
               │ Encrypted Blob                        │ Job IDs Only
               ▼                                       ▼
┌──────────────────────────────┐        ┌──────────────────────────────────────┐
│  BACKBLAZE B2 + MONGODB rs0  │        │           REDIS / BULLMQ             │
│  • B2: Encrypted .enc blobs  │        │  • file-scan-queue                   │
│  • Files: Permanent metadata │        │  • Exponential backoff retries       │
│  • Outbox: Ephemeral DEKs    │        │  • Distributed API rate-limit store  │
└──────────────┬───────────────┘        └──────────────────┬───────────────────┘
               │                                           │
               └───────────────────┬───────────────────────┘
                                   ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                STANDALONE THREAT WORKER (Node.js + ClamAV)                   │
│  1. Reads workerEncryptedDEK from MongoDB Outbox (idempotency-guarded)       │
│  2. Downloads ciphertext from B2 into RAM; unwraps DEK with RSA Private Key  │
│  3. Validates AES-GCM auth tag & decrypts strictly in RAM (never hits disk)  │
│  4. Streams plaintext over TCP (INSTREAM) to ClamAV Daemon                   │
│  5. CLEAN ─► Unlocks file | INFECTED ─► Deletes B2 blob & marks QUARANTINED  │
│  6. ZERO-KNOWLEDGE PURGE ─► Deletes Outbox doc & wipes RAM buffers (.fill(0))│
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## Cryptographic Architecture

### 1. Three-Tier Key Hierarchy
| Key | Scope | Derivation / Generation | Storage |
| :--- | :--- | :--- | :--- |
| **KEK** | Session / Auth | `PBKDF2(masterPassword, salt)` in browser | Never stored; wiped on logout |
| **MVK** | User Vault | Random 256-bit AES key at registration | Stored encrypted (`encryptedMVK`) in MongoDB |
| **DEK** | Single File | Random 256-bit AES key per upload | Stored wrapped (`userEncryptedDEK`) per file |

### 2. Zero-Knowledge Purge Guarantee
During upload, the file's DEK is wrapped twice: once with the user's MVK (`userEncryptedDEK`) and once with the Threat Worker's RSA-OAEP-256 public key (`workerEncryptedDEK`).
- `workerEncryptedDEK` is **never** sent to Redis or stored on the `File` document; it lives exclusively in the temporary `Outbox` collection.
- Upon scan completion (`CLEAN` or `QUARANTINED`), the worker permanently deletes the `Outbox` record and overwrites all sensitive RAM buffers with zeroes.
- Even if the server database, object storage, and worker RSA private key are compromised later, previously scanned files remain mathematically unrecoverable without the user's MVK.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React, Tailwind CSS, WebCrypto API, Framer Motion, Three.js (`@react-three/fiber`), Lenis, Lucide React, DaisyUI |
| **Backend API** | Node.js (ESM), Express.js, Mongoose, Helmet, Cookie-Parser, `express-rate-limit` + `rate-limit-redis` |
| **Cryptography** | Browser WebCrypto API (`AES-256-GCM`, `PBKDF2`, `RSA-OAEP`), Node.js `crypto`, Shamir's Secret Sharing (2-of-3) |
| **Storage & Queue** | Backblaze B2 (S3-compatible via `@aws-sdk/client-s3` & `@aws-sdk/lib-storage`), MongoDB Replica Set (`rs0`), Redis, BullMQ |
| **Threat Scanning** | Standalone BullMQ Worker, ClamAV Daemon (`clamd` via `clamscan`), EICAR local dev signature fallback |

---

## Project Structure

```text
CipherDrop/
├── backend/
│   ├── src/
│   │   ├── bullmq/          # BullMQ queue producer & threat scan worker
│   │   ├── controllers/     # Auth, file streaming, email templates
│   │   ├── db/              # MongoDB Replica Set & Redis connections
│   │   ├── middlewares/     # JWT verification & error handling
│   │   ├── models/          # User, File, and Outbox Mongoose schemas
│   │   ├── routes/          # Public & protected Express routers
│   │   ├── utils/           # ApiError, ApiResponse, asyncHandler
│   │   ├── app.js           # Conditional body parser, CORS, rate limiting, error suppression
│   │   ├── index.js         # API server entrypoint
│   │   └── workers.index.js # Standalone threat worker entrypoint
│   └── package.json
└── frontend/
    ├── src/                 # React UI, WebCrypto engine, Shamir SSS helpers
    └── package.json
```

---

## Getting Started

### Prerequisites

- **Node.js** `v20+`
- **MongoDB** running as a **Replica Set** (`rs0` — required for multi-document ACID transactions; MongoDB Atlas M0+ works out of the box)
- **Redis** `v7+` (local, Docker, or Upstash/Redis Cloud)
- **Backblaze B2** bucket with S3-compatible credentials
- **ClamAV Daemon** (optional in `development` mode when `BYPASS_CLAMAV=true`)

### 1. Clone the Repository

```bash
git clone [https://github.com/lucky-ali-786/CipherDrop.git](https://github.com/lucky-ali-786/CipherDrop.git)
cd CipherDrop
```

### 2. Generate Worker RSA-OAEP Keypair

Generate a 2048-bit RSA keypair for ephemeral threat-scan DEK wrapping:

```bash
openssl genpkey -algorithm RSA -out worker_private.pem -pkeyopt rsa_keygen_bits:2048
openssl rsa -pubout -in worker_private.pem -out worker_public.pem
```

Convert newlines to `\n` when pasting into `.env` (e.g., `awk 'NF {sub(/\r/, ""); printf "%s\\n",$0;}' worker_private.pem`).

### 3. Start Redis & ClamAV (Docker)

```bash
# Start Redis
docker run -d --name cipherdrop-redis -p 6379:6379 redis:7-alpine

# Start ClamAV Daemon (optional if using BYPASS_CLAMAV=true locally)
docker run -d --name cipherdrop-clamav -p 3310:3310 clamav/clamav:latest
```

### 4. Configure Backend Environment

Create `backend/.env`:

```env
PORT=8000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173

# MongoDB Replica Set URI (required for ACID transactions)
MONGODB_URI=mongodb://127.0.0.1:27017/cipherdrop?replicaSet=rs0

# Redis (BullMQ + Rate Limiter)
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_PASSWORD=

# Authentication (HttpOnly Cookies)
ACCESS_TOKEN_SECRET=your_access_token_secret
ACCESS_TOKEN_EXPIRY=1d
REFRESH_TOKEN_SECRET=your_refresh_token_secret
REFRESH_TOKEN_EXPIRY=7d

# Email / OTP Delivery (SMTP)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password

# Backblaze B2 (S3-Compatible)
B2_ENDPOINT=[https://s3.us-west-004.backblazeb2.com](https://s3.us-west-004.backblazeb2.com)
B2_REGION=us-west-004
B2_BUCKET_NAME=your-cipherdrop-bucket
B2_ACCESS_KEY_ID=your_b2_key_id
B2_SECRET_ACCESS_KEY=your_b2_application_key
MAX_FILE_SIZE=104857600

# Worker Asymmetric Keys (escape newlines as \n)
WORKER_RSA_PUBLIC_KEY="-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----"
WORKER_RSA_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"

# ClamAV Daemon
CLAMAV_HOST=127.0.0.1
CLAMAV_PORT=3310
BYPASS_CLAMAV=false
```

> **Local Dev Tip:** Set `BYPASS_CLAMAV=true` with `NODE_ENV=development` if you want to test the full decryption and EICAR malware quarantine pipeline without running the ClamAV container.

### 5. Install Dependencies & Launch Services

Open three terminals:

**Terminal 1 — API Server:**
```bash
cd backend
npm install
npm run dev
```

**Terminal 2 — Standalone Threat Scan Worker:**
```bash
cd backend
node src/workers.index.js
```

**Terminal 3 — React Frontend:**
```bash
cd frontend
npm install
npm run dev
```

Create `frontend/.env` pointing to your API server:
```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

---

## API Overview

### User & Key Management (`/api/v1/user`)
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/salt` | Public | Fetch user salt for client-side PBKDF2 derivation |
| `POST` | `/request-otp` | Public | Send 3-minute email verification OTP |
| `POST` | `/register` | Public | Store `authHash`, `salt`, `encryptedMVK`, and Shamir Share 1 |
| `POST` | `/login` | Public | Authenticate and issue `HttpOnly` JWT cookies + `encryptedMVK` |
| `POST` | `/forgot-password` | Public | Trigger recovery OTP email |
| `POST` | `/verify-recovery-otp` | Public | Verify OTP and release `recoveryShare1` (`1:base64`) |
| `POST` | `/reset-password` | Public | Save re-wrapped `encryptedMVK` and updated credentials |
| `GET` | `/me` | JWT | Fetch active authenticated session |
| `PUT` | `/rotate-password` | JWT | $O(1)$ password rotation via re-wrapped MVK |
| `POST` | `/logout` | JWT | Clear auth cookies and end session |

### Encrypted Vault Files (`/api/v1/files`)
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/worker-public-key` | JWT | Fetch worker RSA-OAEP public key before upload |
| `POST` | `/` | JWT | Zero-buffer encrypted stream upload (`x-cipher-*` headers) |
| `GET` | `/` | JWT | List vault metadata and live scan statuses (`PENDING`, `SCANNING`, `CLEAN`, `QUARANTINED`) |
| `GET` | `/:fileId` | JWT | Stream encrypted blob + wrapped DEK/IV headers (only when `CLEAN`) |
| `DELETE` | `/:fileId` | JWT | Permanently delete blob from Backblaze B2 and records from MongoDB |

---

## Security Testing (EICAR Malware Check)

To verify end-to-end RAM decryption, ClamAV detection, B2 quarantine deletion, and Zero-Knowledge Purge without real malware, create a `.txt` file containing the standard EICAR antivirus test string and upload it through the dashboard:

```text
X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*
```

Expected behavior:
1. File encrypts in browser RAM and streams to Backblaze B2 (`PENDING` → `SCANNING`).
2. Worker unwraps DEK, decrypts in RAM, detects `Eicar-Test-Signature`, deletes the blob from Backblaze B2, marks the file `QUARANTINED`, purges the `Outbox` record, and zeroes memory buffers.

---

## Author

**Lucky Ali**  
[GitHub](https://github.com/lucky-ali-786) · [LinkedIn](https://linkedin.com/in/lucky-ali-82b499331)

## License

This project is licensed under the MIT License.
