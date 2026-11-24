import mongoose, { Schema } from 'mongoose';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

const userSchema = new Schema(
    {
        email: {
            type: String,
            required: [true, 'Email is required'],
            unique: true,
            lowercase: true,
            trim: true,
            index: true,
        },
        passwordHash: {
            type: String,
            required: [true, 'Password hash is required'],
            select: false, 
        },
        accountSalt: {
            type: String,
            required: true,
            description: "Used by the frontend to derive the temporary KEK"
        },
        publicKey: {
            type: String,
            description: "User's public RSA-OAEP key for envelope sharing"
        },
        userEncryptedMVK: {
            type: String,
            required: true,
            description: "The 256-bit Master Vault Key (MVK) wrapped by the password-derived KEK via AES-KW"
        },
        recoveryShare1: {
            type: String,
            required: true,
            description: "Share 1 of 3 for the MVK. Yields 0 bits of entropy on its own."
        },
        emergencyContactEmail: {
            type: String,
            trim: true,
            lowercase: true,
            default: null,
            description: "Email of the trusted contact holding Share 3"
        }
    },
    { timestamps: true }
);

// CORRECTED: Removed 'next' and try/catch. Mongoose auto-catches errors thrown in async functions.
userSchema.pre('save', async function () {
    if (!this.isModified('passwordHash')) return;
    
    const salt = await bcrypt.genSalt(10);
    this.passwordHash = await bcrypt.hash(this.passwordHash, salt);
});

userSchema.methods.isPasswordCorrect = async function (incomingPassword) {
    return await bcrypt.compare(incomingPassword, this.passwordHash);
};

userSchema.methods.generateAccessToken = function () {
    return jwt.sign(
        { _id: this._id, email: this.email },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN }
    );
};

export const User = mongoose.model('User', userSchema);