import { Queue } from 'bullmq';
import { connection } from '../db/redis.js';
export const emailqueue = new Queue('email-queue', { 
    connection,
    defaultJobOptions: {
        attempts: 3,
        backoff: {
            type: 'exponential',
            delay: 1000 // Retries after 1s, 2s, 4s if the email provider API fails
        },
        removeOnComplete: true, // Keep Redis RAM clean
        removeOnFail: false     // Retain failed jobs for debugging
    }
});
export const fileScanQueue = new Queue('file-scan-queue', { 
    connection,
    defaultJobOptions: {
        attempts: 3,
        backoff: {
            type: 'exponential',
            delay: 5000 // 5-second backoff allows Backblaze B2 time to recover if rate-limited
        },
        removeOnComplete: true,
        removeOnFail: 100 // Keep a limited history of failed scans for security audits
    }
});

// Optional: Global error listeners for the queues to prevent unhandled rejections
emailqueue.on('error', (err) => {
    console.error('📧 Email Queue Error:', err.message);
});

fileScanQueue.on('error', (err) => {
    console.error('🛡️ File Scan Queue Error:', err.message);
});