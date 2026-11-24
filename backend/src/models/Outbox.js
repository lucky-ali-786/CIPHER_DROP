import mongoose, { Schema } from 'mongoose';

const outboxSchema = new Schema(
    {
        fileId: {
            type: Schema.Types.ObjectId,
            ref: 'File',
            required: true,
            description: "Reference to the main File document"
        },
        objectKey: {
            type: String,
            required: true,
            description: "The Backblaze B2 storage key needed by the threat worker"
        },
        
        // We must provide the worker's wrapped DEK so the isolated scanner can decrypt the file
        workerEncryptedDEK: {
            type: String,
            required: true,
            description: "The Document Encryption Key wrapped by the Worker's RSA Public Key"
        },
        iv: {
            type: String,
            required: true
        },
        
        // Queue state tracking
        status: {
            type: String,
            enum: ['QUEUED', 'PROCESSING', 'DISPATCHED', 'FAILED'],
            default: 'QUEUED',
            index: true
        },
        
        // Lock mechanism for atomic polling
        lockedAt: {
            type: Date,
            default: null
        },
        errorLog: {
            type: String,
            default: null
        }
    },
    {
        timestamps: true
    }
);

// Critical Index: The poller heavily queries for QUEUED items. 
// Without this index, the poller would do a full collection scan every 2 seconds, destroying performance.
outboxSchema.index({ status: 1, lockedAt: 1 });

export const Outbox = mongoose.model('Outbox', outboxSchema);