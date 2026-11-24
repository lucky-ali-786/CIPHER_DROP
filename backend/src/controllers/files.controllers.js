import mongoose from 'mongoose';
import crypto from 'crypto';
import { PassThrough } from 'stream';
import { S3Client, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { File } from '../models/File.js';
import { Outbox } from '../models/Outbox.js';
import { fileScanQueue } from '../bullmq/producer.js';
import { asyncHandler } from '../utils/asynchandler.js';
import { ApiError } from '../utils/apierror.js';
import { ApiResponse as Apiresponse } from '../utils/Apiresponse.js';

const ALLOWED_MIME_TYPES = [
    'application/pdf',
    'application/zip',
    'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/csv'
];

const MAX_FILE_SIZE = Number(process.env.MAX_FILE_SIZE) || 104857600; // 100MB

const s3Client = new S3Client({
    endpoint: process.env.B2_ENDPOINT,
    region: process.env.B2_REGION,
    credentials: {
        accessKeyId: process.env.B2_ACCESS_KEY_ID,
        secretAccessKey: process.env.B2_SECRET_ACCESS_KEY,
    }
});

// ==========================================
// 1. GET WORKER RSA PUBLIC KEY (Pre-Upload)
// ==========================================
export const getWorkerPublicKey = asyncHandler(async (req, res) => {
    const publicKeyPem = process.env.WORKER_RSA_PUBLIC_KEY?.replace(/\\n/g, '\n');

    if (!publicKeyPem) {
        throw new ApiError(500, "Worker public key is not configured on the server.");
    }

    return res
        .status(200)
        .json(new Apiresponse(200, { publicKey: publicKeyPem }, "Worker public key retrieved."));
});

// ==========================================
// 2. ZERO-BUFFER UPLOAD + ACID + DIRECT QUEUE PUSH
// ==========================================
export const uploadEncryptedFile = asyncHandler(async (req, res) => {
    console.log("📦 Incoming File Size (Bytes):", req.headers['content-length']);
    const rawName = req.headers['x-cipher-name'];
    const originalName = rawName ? decodeURIComponent(rawName) : null;
    const mimeType = req.headers['x-cipher-mime'];
    const size = Number(req.headers['x-cipher-size']);
    const iv = req.headers['x-cipher-iv'];
    const userEncryptedDEK = req.headers['x-cipher-user-dek'];
    const workerEncryptedDEK = req.headers['x-cipher-worker-dek'];

    if (!originalName || !mimeType || !size || !iv || !userEncryptedDEK || !workerEncryptedDEK) {
        throw new ApiError(400, "Missing required cryptographic or file metadata headers.");
    }

    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
        throw new ApiError(415, `Unsupported MIME type: ${mimeType}`);
    }

    if (Number.isNaN(size) || size <= 0 || size > MAX_FILE_SIZE) {
        throw new ApiError(413, "File size must be between 1 byte and 100MB.");
    }

    const fileUuid = crypto.randomUUID();
    const objectKey = `vault/${req.user._id}/${fileUuid}.enc`;

    // Track committed resources above try-block for compensating rollback on failure
    let b2UploadCompleted = false;
    let createdFile = null;
    let createdOutbox = null;

    try {
        // 1. Zero-buffer PassThrough stream directly to Backblaze B2
        const pass = new PassThrough();

        let uploadedBytes = 0;
        pass.on('data', (chunk) => {
            uploadedBytes += chunk.length;
        });

        req.pipe(pass);

        const parallelUpload = new Upload({
            client: s3Client,
            params: {
                Bucket: process.env.B2_BUCKET_NAME,
                Key: objectKey,
                Body: pass,
                ContentType: 'application/octet-stream',
            },
            queueSize: 4,
            partSize: 5 * 1024 * 1024,
            leavePartsOnError: false,
        });

        await parallelUpload.done();
        b2UploadCompleted = true;
        console.log(`✅ Successfully streamed ${uploadedBytes} bytes to Backblaze B2!`);

        // 2. Commit File + Outbox atomically in MongoDB ACID Transaction
        const session = await mongoose.startSession();
        let txFile = null;
        let txOutbox = null;

        try {
            await session.withTransaction(async () => {
                const [fileDoc] = await File.create(
                    [
                        {
                            objectKey,
                            iv,
                            userEncryptedDEK,
                            originalName,
                            mimeType,
                            size,
                            scanStatus: 'PENDING',
                            ownerId: req.user._id,
                        }
                    ],
                    { session }
                );

                const [outboxDoc] = await Outbox.create(
                    [
                        {
                            fileId: fileDoc._id,
                            objectKey,
                            workerEncryptedDEK,
                            iv,
                            status: 'DISPATCHED',
                            lockedAt: new Date(),
                        }
                    ],
                    { session }
                );

                txFile = fileDoc;
                txOutbox = outboxDoc;
            });

            // Assign only after transaction commits successfully
            createdFile = txFile;
            createdOutbox = txOutbox;
        } finally {
            await session.endSession();
        }

        // 3. Push ONLY IDs to Redis BullMQ (workerEncryptedDEK stays strictly in MongoDB Outbox)
        await fileScanQueue.add(
            'scan-encrypted-file',
            {
                outboxId: createdOutbox._id.toString(),
                fileId: createdFile._id.toString(),
            },
            {
                jobId: createdOutbox._id.toString(),
                attempts: 3,
                backoff: { type: 'exponential', delay: 2000 },
                removeOnComplete: true,
            }
        );

        return res.status(201).json(
            new Apiresponse(
                201,
                {
                    file: {
                        _id: createdFile._id,
                        originalName: createdFile.originalName,
                        mimeType: createdFile.mimeType,
                        size: createdFile.size,
                        scanStatus: createdFile.scanStatus,
                        createdAt: createdFile.createdAt,
                    }
                },
                "Encrypted file streamed to vault and dispatched for threat inspection."
            )
        );
    } catch (error) {
        // Compensating Rollback A: Delete orphaned Backblaze B2 blob
        if (b2UploadCompleted) {
            try {
                await s3Client.send(
                    new DeleteObjectCommand({
                        Bucket: process.env.B2_BUCKET_NAME,
                        Key: objectKey,
                    })
                );
            } catch (cleanupErr) {
                console.error(`⚠️ Failed to delete orphaned B2 object (${objectKey}):`, cleanupErr.message);
            }
        }

        // Compensating Rollback B: Delete orphaned MongoDB File & Outbox if Redis dispatch failed
        if (createdFile || createdOutbox) {
            const cleanupTasks = [];
            if (createdFile) cleanupTasks.push(File.deleteOne({ _id: createdFile._id }));
            if (createdOutbox) cleanupTasks.push(Outbox.deleteOne({ _id: createdOutbox._id }));

            const results = await Promise.allSettled(cleanupTasks);
            results.forEach((result) => {
                if (result.status === 'rejected') {
                    console.error('⚠️ Failed to delete orphaned MongoDB record:', result.reason?.message);
                }
            });
        }

        throw new ApiError(500, error.message || "File upload failed.");
    }
});

// ==========================================
// 3. LIST USER FILES (Dashboard Metadata)
// ==========================================
export const getUserFiles = asyncHandler(async (req, res) => {
    const { status } = req.query;

    const query = { ownerId: req.user._id };
    if (status && ['PENDING', 'SCANNING', 'CLEAN', 'QUARANTINED'].includes(status.toUpperCase())) {
        query.scanStatus = status.toUpperCase();
    }

    const files = await File.find(query)
        .select("-userEncryptedDEK -iv -objectKey -__v")
        .sort({ createdAt: -1 })
        .lean();

    return res
        .status(200)
        .json(new Apiresponse(200, { files }, "Vault files fetched successfully."));
});

// ==========================================
// 4. STREAM & UNLOCK SINGLE FILE (Download)
// ==========================================
export const downloadEncryptedFile = asyncHandler(async (req, res) => {
    const { fileId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(fileId)) {
        throw new ApiError(400, "Invalid file ID.");
    }

    const file = await File.findOne({
        _id: fileId,
        ownerId: req.user._id,
    });

    if (!file) {
        throw new ApiError(404, "File not found in your vault.");
    }

    if (file.scanStatus !== 'CLEAN') {
        throw new ApiError(
            403,
            `File cannot be unlocked. Current security status: ${file.scanStatus}`
        );
    }

    const getCommand = new GetObjectCommand({
        Bucket: process.env.B2_BUCKET_NAME,
        Key: file.objectKey,
    });

    const s3Response = await s3Client.send(getCommand);

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('x-cipher-iv', file.iv);
    res.setHeader('x-cipher-user-dek', file.userEncryptedDEK);
    res.setHeader('x-cipher-mime', file.mimeType);
    res.setHeader('x-cipher-name', encodeURIComponent(file.originalName));
    res.setHeader('x-cipher-size', file.size.toString());
    res.setHeader(
        'Access-Control-Expose-Headers',
        'x-cipher-iv, x-cipher-user-dek, x-cipher-mime, x-cipher-name, x-cipher-size'
    );

    s3Response.Body.on('error', (streamErr) => {
        console.error(`❌ B2 Download Stream Error for ${file._id}:`, streamErr.message);
        if (!res.headersSent) {
            res.status(500).end();
        }
    });

    s3Response.Body.pipe(res);
});

// ==========================================
// 5. DELETE FILE FROM VAULT & B2
// ==========================================
export const deleteUserFile = asyncHandler(async (req, res) => {
    const { fileId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(fileId)) {
        throw new ApiError(400, "Invalid file ID.");
    }

    const file = await File.findOne({
        _id: fileId,
        ownerId: req.user._id,
    });

    if (!file) {
        throw new ApiError(404, "File not found in your vault.");
    }

    if (file.scanStatus !== 'QUARANTINED') {
        await s3Client.send(
            new DeleteObjectCommand({
                Bucket: process.env.B2_BUCKET_NAME,
                Key: file.objectKey,
            })
        );
    }

    const session = await mongoose.startSession();
    try {
        await session.withTransaction(async () => {
            await File.deleteOne({ _id: file._id }, { session });
            await Outbox.deleteOne({ fileId: file._id }, { session });
        });
    } finally {
        await session.endSession();
    }

    return res
        .status(200)
        .json(new Apiresponse(200, {}, "File permanently deleted from vault."));
});