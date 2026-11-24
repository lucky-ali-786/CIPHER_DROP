import { Outbox } from '../models/Outbox.js';
import { fileScanQueue } from './producer.js';

const POLL_INTERVAL_MS = 2000; // Poll MongoDB every 2 seconds
const LOCK_TIMEOUT_MS = 2 * 60 * 1000; // Reclaim locks older than 2 minutes

let pollerInterval = null;
let isPolling = false;

const processOutboxBatch = async () => {
    if (isPolling) return;
    isPolling = true;

    try {
        const staleThreshold = new Date(Date.now() - LOCK_TIMEOUT_MS);

        while (true) {
            // 1. Atomically claim the oldest QUEUED (or stalled PROCESSING) Outbox record
            const outboxJob = await Outbox.findOneAndUpdate(
                {
                    $or: [
                        { status: 'QUEUED' },
                        { status: 'PROCESSING', lockedAt: { $lt: staleThreshold } }
                    ]
                },
                {
                    $set: {
                        status: 'PROCESSING',
                        lockedAt: new Date()
                    }
                },
                {
                    sort: { createdAt: 1 },
                    new: true
                }
            );
            if (!outboxJob) break;
            try {
                // 2. Push job to Redis (file-scan-queue) for the standalone worker
                await fileScanQueue.add(
                    'scan-encrypted-file',
                    {
                        outboxId: outboxJob._id.toString(),
                        fileId: outboxJob.fileId.toString(),
                        objectKey: outboxJob.objectKey,
                        workerEncryptedDEK: outboxJob.workerEncryptedDEK,
                        iv: outboxJob.iv
                    },
                    {
                        jobId: outboxJob._id.toString() // Prevents duplicate jobs in Redis
                    }
                );

                // 3. Mark as DISPATCHED in MongoDB
                await Outbox.updateOne(
                    { _id: outboxJob._id },
                    { $set: { status: 'DISPATCHED' } }
                );

                console.log(`🚀 [Outbox Poller] Dispatched File ${outboxJob.fileId} to file-scan-queue`);
            } catch (redisError) {
                console.error(`❌ [Outbox Poller] Redis push failed for ${outboxJob._id}:`, redisError.message);

                // Revert to QUEUED so the next poll tick retries
                await Outbox.updateOne(
                    { _id: outboxJob._id },
                    {
                        $set: {
                            status: 'QUEUED',
                            lockedAt: null,
                            errorLog: redisError.message
                        }
                    }
                );
                break;
            }
        }
    } catch (dbError) {
        console.error('❌ [Outbox Poller] Database error:', dbError.message);
    } finally {
        isPolling = false;
    }
};

export const startOutboxPoller = () => {
    if (pollerInterval) return;
    console.log('🔄 [Outbox Poller] Polling MongoDB Outbox every 2s...');
    // Run immediately on boot to pick up any jobs waiting in MongoDB, then every 2s
    processOutboxBatch();
    pollerInterval = setInterval(processOutboxBatch, POLL_INTERVAL_MS);
};
export const stopOutboxPoller = () => {
    if (pollerInterval) {
        clearInterval(pollerInterval);
        pollerInterval = null;
        console.log('🛑 [Outbox Poller] Stopped.');
    }
};