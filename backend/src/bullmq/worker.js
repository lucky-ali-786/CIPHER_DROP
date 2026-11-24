import '../loadenv.js';
import { Worker } from 'bullmq';
import crypto from 'crypto';
import { Readable } from 'stream';
import { S3Client, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import NodeClam from 'clamscan';
import { connection } from '../db/redis.js';
import { File } from '../models/File.js';
import { Outbox } from '../models/Outbox.js';
import connectDB from '../db/conect.db.js';

const startServer = async () => {
    try {
        await connectDB();
        console.log("MongoDB connected successfully");
    } catch (error) {
        console.error("Database connection failed:", error);
    }
};
startServer();

const s3Client = new S3Client({
    endpoint: process.env.B2_ENDPOINT,
    region: process.env.B2_REGION,
    credentials: {
        accessKeyId: process.env.B2_ACCESS_KEY_ID,
        secretAccessKey: process.env.B2_SECRET_ACCESS_KEY,
    },
});

// 2. Singleton Promise for ClamAV Daemon Initialization
let clamscanPromise = null;
const getClamScanner = () => {
    if (!clamscanPromise) {
        clamscanPromise = new NodeClam().init({
            removeInfected: false, // Handled manually in RAM
            quarantineInfected: false,
            debugMode: false,
            clamdscan: {
                socket: process.env.CLAMAV_SOCKET || false,
                host: process.env.CLAMAV_HOST || '127.0.0.1',
                port: Number(process.env.CLAMAV_PORT) || 3310,
                timeout: 60000,
                localFallback: false,
            },
            preference: 'clamdscan',
        });
    }
    return clamscanPromise;
};

// Helper: Convert S3 ReadableStream into a single RAM Buffer
const streamToBuffer = async (readableStream) => {
    const chunks = [];
    for await (const chunk of readableStream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
};

// 3. The Threat Scan Worker
export const fileScanWorker = new Worker(
    'file-scan-queue',
    async (job) => {
        const { outboxId, fileId } = job.data;

        // Allocate references outside try-block so the finally-block can zero them out
        let rawDekBuffer = null;
        let encryptedBuffer = null;
        let plaintextBuffer = null;

        try {
            // STEP 0: Fetch ephemeral key material from MongoDB Outbox (never stored in Redis)
            const outbox = await Outbox.findById(outboxId);
            if (!outbox) {
                console.warn(`⚠️ [Threat Worker] Outbox ${outboxId} already purged. Skipping duplicate job.`);
                return { status: 'ALREADY_PURGED' };
            }

            const { objectKey, workerEncryptedDEK, iv } = outbox;

            // STEP 1: Mark File as SCANNING
            await File.findByIdAndUpdate(fileId, {
                $set: { scanStatus: 'SCANNING' },
            });

            // STEP 2: Download Encrypted Blob from Backblaze B2 into RAM
            const getCommand = new GetObjectCommand({
                Bucket: process.env.B2_BUCKET_NAME,
                Key: objectKey,
            });
            const s3Response = await s3Client.send(getCommand);
            encryptedBuffer = await streamToBuffer(s3Response.Body);

            // WebCrypto AES-GCM appends the 16-byte Auth Tag to the end of the ciphertext
            if (encryptedBuffer.length <= 16) {
                throw new Error('Malformed ciphertext: payload smaller than AES-GCM auth tag.');
            }

            // STEP 3: Asymmetric Unwrap of workerEncryptedDEK using Worker RSA Private Key
            const privateKeyPem = process.env.WORKER_RSA_PRIVATE_KEY?.replace(/\\n/g, '\n');
            if (!privateKeyPem) {
                throw new Error('Worker RSA private key is not configured.');
            }

            rawDekBuffer = crypto.privateDecrypt(
                {
                    key: privateKeyPem,
                    padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
                    oaepHash: 'sha256',
                },
                Buffer.from(workerEncryptedDEK, 'base64')
            );

            // STEP 4: Verify AES-256-GCM Tag & Decrypt in Volatile Memory
            const ivBuffer = Buffer.from(iv, 'base64');
            const authTag = encryptedBuffer.subarray(encryptedBuffer.length - 16);
            const ciphertext = encryptedBuffer.subarray(0, encryptedBuffer.length - 16);

            const decipher = crypto.createDecipheriv('aes-256-gcm', rawDekBuffer, ivBuffer);
            decipher.setAuthTag(authTag);

            plaintextBuffer = Buffer.concat([
                decipher.update(ciphertext),
                decipher.final(), // Throws immediately if a single byte was tampered with
            ]);

            // STEP 5: Pipe Plaintext RAM Buffer to ClamAV Daemon
            let isInfected = false;
            let viruses = [];

            if (process.env.BYPASS_CLAMAV === 'true' && process.env.NODE_ENV === 'development') {
                const eicarSignature = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
                if (plaintextBuffer.toString('utf8', 0, 128).includes(eicarSignature)) {
                    isInfected = true;
                    viruses = ['Eicar-Test-Signature'];
                }
            } else {
                const clamscan = await getClamScanner();
                const plaintextStream = Readable.from(plaintextBuffer);
                const scanResult = await clamscan.scanStream(plaintextStream);
                isInfected = scanResult.isInfected;
                viruses = scanResult.viruses;
            }

            // STEP 6: State Resolution & True Zero-Knowledge Purge
            if (isInfected) {
                console.warn(`🚨 [Threat Worker] Malware detected in File ${fileId}:`, viruses);

                // 6A. Destroy malicious ciphertext in Backblaze B2
                await s3Client.send(
                    new DeleteObjectCommand({
                        Bucket: process.env.B2_BUCKET_NAME,
                        Key: objectKey,
                    })
                );

                // 6B. Mark File as QUARANTINED
                await File.findByIdAndUpdate(fileId, {
                    $set: { scanStatus: 'QUARANTINED' },
                });

                // 6C. Permanently delete the ONLY server-side copy of workerEncryptedDEK
                await Outbox.findByIdAndDelete(outboxId);

                return { status: 'QUARANTINED', viruses };
            } else {
                // 6A. Mark File as CLEAN (Unlocks file for user dashboard)
                await File.findByIdAndUpdate(fileId, {
                    $set: { scanStatus: 'CLEAN' },
                });

                // 6B. THE ZERO-KNOWLEDGE PURGE: Permanently destroy workerEncryptedDEK
                await Outbox.findByIdAndDelete(outboxId);

                return { status: 'CLEAN' };
            }
        } catch (error) {
            const maxAttempts = job.opts.attempts ?? 1;
            await Outbox.findByIdAndUpdate(outboxId, {
                $set: {
                    status: job.attemptsMade + 1 >= maxAttempts ? 'FAILED' : 'DISPATCHED',
                    errorLog: error.message,
                },
            }).catch((dbErr) => {
                console.error(`⚠️ [Threat Worker] Failed to log Outbox error (${outboxId}):`, dbErr.message);
            });

            throw error; // Re-throw so BullMQ triggers exponential backoff retry
        } finally {
            // STEP 7: Cryptographic Memory Sanitization
            // Overwrite V8 heap buffers with zeroes before garbage collection
            if (rawDekBuffer) rawDekBuffer.fill(0);
            if (plaintextBuffer) plaintextBuffer.fill(0);
            if (encryptedBuffer) encryptedBuffer.fill(0);
        }
    },
    {
        connection,
        // Strictly limit concurrency to 2 so two 100MB files never exceed ~200MB of worker RAM
        concurrency: 2,
    }
);

fileScanWorker.on('completed', (job, result) => {
    console.log(`🛡️ [Threat Worker] File ${job.data.fileId} scan finished: ${result.status}`);
});

fileScanWorker.on('failed', (job, err) => {
    console.error(`❌ [Threat Worker] Job ${job?.id} (File ${job?.data?.fileId}) failed:`, err.message);
});