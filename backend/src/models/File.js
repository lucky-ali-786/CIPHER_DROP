import mongoose, { Schema } from 'mongoose';

const fileSchema = new Schema(
    {
        // 1. Storage Reference
        objectKey: {
            type: String,
            required: true,
            unique: true,
            index: true,
            description: "The unique path in Backblaze B2 (e.g. vault/user_id/uuid.enc)"
        },

        // 2. Cryptographic Envelope metadata
        iv: {
            type: String,
            required: true,
            description: "Base64 encoded 12-byte Initialization Vector for AES-GCM"
        },
        userEncryptedDEK: {
            type: String,
            required: true,
            description: "The Document Encryption Key wrapped by the User's KEK"
        },

        // 3. Document Metadata
        originalName: {
            type: String,
            required: true,
            description: "The plaintext name of the file before encryption"
        },
        mimeType: {
            type: String,
            required: true,
            enum: [
                'application/pdf',
                'application/zip',
                'text/plain',
                'application/msword',
                'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'text/csv'
            ],
            description: "Strictly enforced document types"
        },
        size: {
            type: Number,
            required: true,
            max: 104857600, // 100MB limit
            description: "Size of the ciphertext payload in bytes"
        },

        // 4. Security & Threat Scanning State
        scanStatus: {
            type: String,
            enum: ['PENDING', 'SCANNING', 'CLEAN', 'QUARANTINED'],
            default: 'PENDING',
            index: true, // Indexed because we query this frequently on the frontend dashboard
            description: "Tracks the BullMQ threat scanner lifecycle"
        },

        // 5. Ownership
        // In a real app, this would be an ObjectId referencing the User model. 
        // For this demo, we'll use a string if you don't have a User schema yet.
        ownerId: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            index: true
        }
    },
    {
        timestamps: true
    }
);

// Compound index to quickly fetch all 'CLEAN' files for a specific user
fileSchema.index({ ownerId: 1, scanStatus: 1 });

export const File = mongoose.model('File', fileSchema);