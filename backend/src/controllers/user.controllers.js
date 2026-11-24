import crypto from 'crypto';
import { User } from '../models/User.js';
import { connection as redisClient } from '../db/redis.js';
import { emailqueue } from '../bullmq/producer.js';
import { asyncHandler } from '../utils/asynchandler.js';
import { ApiError } from '../utils/apierror.js';
import {ApiResponse} from '../utils/Apiresponse.js'
import { htmlTemplate } from './template.js';
const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    maxAge: 24 * 60 * 60 * 1000 
};
export const getAccountSalt = asyncHandler(async (req, res) => {
    const { email } = req.query;
    console.log(email)
    if (!email) {
        throw new ApiError(400, "Email query parameter is required.");
    }
    const user = await User.findOne({ email: email.toLowerCase().trim() }).select("accountSalt");
    if (!user) {
        throw new ApiError(404, "Account not found.");
    }

    return res.status(200).json(
        new ApiResponse(200, { accountSalt: user.accountSalt }, "Account salt retrieved.")
    );
});
export const requestRegistrationOtp = asyncHandler(async (req, res) => {
    const { 
        email, 
        clientPasswordHash, 
        accountSalt, 
        userEncryptedMVK, 
        recoveryShare1, 
        emergencyContactEmail,
        publicKey
    } = req.body;

    if (!email || !clientPasswordHash || !accountSalt || !userEncryptedMVK || !recoveryShare1) {
        throw new ApiError(400, "Missing required Zero-Knowledge cryptographic fields.");
    }

    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
        throw new ApiError(409, "User already exists. Please log in.");
    }
    const otp = crypto.randomInt(100000, 999999).toString();
    const verificationToken = crypto.randomUUID();
    const redisKey = `otp:register:${verificationToken}`;

    // Cache the wrapped crypto payloads safely in Redis
    await redisClient.set(
        redisKey,
        JSON.stringify({
            email: normalizedEmail,
            clientPasswordHash,
            accountSalt,
            userEncryptedMVK,
            recoveryShare1,
            emergencyContactEmail: emergencyContactEmail || null,
            publicKey: publicKey || null,
            otp
        }),
        "EX",
        3 * 60 
    );

    const htmlContent = htmlTemplate("Vault User", otp); 
    await emailqueue.add("email-queue", {
        email: normalizedEmail,
        message: { htmlTemplate: htmlContent },
    }, { priority: 1 });

    if (process.env.NODE_ENV === "development") {
        console.log(`🔐 [DEV] Registration OTP for ${normalizedEmail}: ${otp}`);
    }

    return res
        .status(200)
        .json(new ApiResponse(200, { verificationToken }, "OTP sent successfully to email."));
});
export const registerUser = asyncHandler(async (req, res) => {
    const { otp, verificationToken } = req.body;

    if (!otp || !verificationToken) {
        throw new ApiError(400, "OTP and verificationToken are required.");
    }

    const redisKey = `otp:register:${verificationToken}`;
    const data = await redisClient.get(redisKey);

    if (!data) {
        throw new ApiError(400, "Session expired. Please request a new OTP.");
    }

    const parsedData = JSON.parse(data);

    if (parsedData.otp !== otp) {
        throw new ApiError(400, "Invalid OTP.");
    }

    const exists = await User.findOne({ email: parsedData.email });
    if (exists) {
        await redisClient.del(redisKey);
        throw new ApiError(409, "User already exists. Please log in.");
    }

    const user = await User.create({
        email: parsedData.email,
        passwordHash: parsedData.clientPasswordHash,
        accountSalt: parsedData.accountSalt,
        userEncryptedMVK: parsedData.userEncryptedMVK,
        recoveryShare1: parsedData.recoveryShare1,
        emergencyContactEmail: parsedData.emergencyContactEmail,
        publicKey: parsedData.publicKey
    });

    if (!user) {
        throw new ApiError(500, "User registration failed at the database level.");
    }

    await redisClient.del(redisKey);

    const accessToken = user.generateAccessToken();
    const createdUser = await User.findById(user._id).select("-passwordHash -recoveryShare1 -__v");

    return res
        .status(201)
        .cookie("accessToken", accessToken, cookieOptions)
        .json(new ApiResponse(201, { user: createdUser }, "User verified and registered successfully. Vault initialized."));
});

export const loginUser = asyncHandler(async (req, res) => {
    const { email, clientPasswordHash } = req.body;

    if (!email || !clientPasswordHash) {
        throw new ApiError(400, "Email and clientPasswordHash are required.");
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select("+passwordHash");
    if (!user) {
        throw new ApiError(401, "Invalid credentials.");
    }

    const isPasswordValid = await user.isPasswordCorrect(clientPasswordHash);
    if (!isPasswordValid) {
        throw new ApiError(401, "Invalid credentials.");
    }

    const accessToken = user.generateAccessToken();
    const loggedInUser = await User.findById(user._id).select("-passwordHash -recoveryShare1 -__v");

    return res
        .status(200)
        .cookie("accessToken", accessToken, cookieOptions)
        .json(new ApiResponse(200, { user: loggedInUser }, "Logged in successfully."));
});
export const logoutUser = asyncHandler(async (req, res) => {
    return res
        .status(200)
        .clearCookie("accessToken", cookieOptions)
        .json(new ApiResponse(200, {}, "Logged out successfully."));
});
export const getCurrentUser = asyncHandler(async (req, res) => {
    return res
        .status(200)
        .json(new ApiResponse(200, { user: req.user }, "Current user fetched successfully."));
});
export const rotatePassword = asyncHandler(async (req, res) => {
    const { currentClientPasswordHash, newClientPasswordHash, newAccountSalt, newUserEncryptedMVK } = req.body;

    if (!currentClientPasswordHash || !newClientPasswordHash || !newAccountSalt || !newUserEncryptedMVK) {
        throw new ApiError(400, "All cryptographic rotation fields are required.");
    }

    const user = await User.findById(req.user._id).select("+passwordHash");
    if (!user) {
        throw new ApiError(404, "User not found.");
    }

    const isCurrentValid = await user.isPasswordCorrect(currentClientPasswordHash);
    if (!isCurrentValid) {
        throw new ApiError(401, "Current password verification failed.");
    }

    user.passwordHash = newClientPasswordHash;
    user.accountSalt = newAccountSalt;
    user.userEncryptedMVK = newUserEncryptedMVK;

    await user.save();

    return res
        .status(200)
        .json(new ApiResponse(200, {}, "Password and MVK rotated successfully."));
});
export const forgotPasswordRequest = asyncHandler(async (req, res) => {
    const { email } = req.body;

    if (!email) {
        throw new ApiError(400, "Email is required.");
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
        return res.status(200).json(
            new ApiResponse(200, {}, "If that email is registered, a recovery OTP has been sent.")
        );
    }

    const otp = crypto.randomInt(100000, 999999).toString();
    await redisClient.set(`otp:recovery:${normalizedEmail}`, otp, "EX", 10 * 60);

    const htmlContent = htmlTemplate("Vault User", otp); 
    await emailqueue.add("email-queue", {
        email: normalizedEmail,
        message: { htmlTemplate: htmlContent },
    }, { priority: 1 });

    if (process.env.NODE_ENV === "development") {
        console.log(`🔐 [DEV] Recovery OTP for ${normalizedEmail}: ${otp}`);
    }

    return res.status(200).json(
        new ApiResponse(200, {}, "If that email is registered, a recovery OTP has been sent.")
    );
});
export const verifyRecoveryOtp = asyncHandler(async (req, res) => {
    const { email, otp } = req.body;

    if (!email || !otp) {
        throw new ApiError(400, "Email and OTP are required.");
    }

    const normalizedEmail = email.toLowerCase().trim();
    const redisKey = `otp:recovery:${normalizedEmail}`;
    const storedOtp = await redisClient.get(redisKey);

    if (!storedOtp || storedOtp !== otp) {
        throw new ApiError(400, "Invalid or expired OTP.");
    }

    await redisClient.del(redisKey);

    const user = await User.findOne({ email: normalizedEmail }).select("recoveryShare1");
    if (!user) {
        throw new ApiError(404, "User not found.");
    }

    const recoveryToken = crypto.randomBytes(32).toString("hex");
    await redisClient.set(`token:recovery:${normalizedEmail}`, recoveryToken, "EX", 10 * 60);

    return res.status(200).json(
        new ApiResponse(
            200,
            { recoveryShare1: user.recoveryShare1, recoveryToken },
            "OTP verified. Combine Share 1 with your Recovery PDF (Share 2) in the browser."
        )
    );
});
export const resetPassword = asyncHandler(async (req, res) => {
    const {
        email,
        recoveryToken,
        newClientPasswordHash,
        newAccountSalt,
        newUserEncryptedMVK
    } = req.body;

    if (!email || !recoveryToken || !newClientPasswordHash || !newAccountSalt || !newUserEncryptedMVK) {
        throw new ApiError(400, "All recovery cryptographic fields are required.");
    }

    const normalizedEmail = email.toLowerCase().trim();
    const redisKey = `token:recovery:${normalizedEmail}`;
    const validToken = await redisClient.get(redisKey);

    if (!validToken || validToken !== recoveryToken) {
        throw new ApiError(401, "Invalid or expired recovery session. Please request a new OTP.");
    }

    const user = await User.findOne({ email: normalizedEmail }).select("+passwordHash");
    if (!user) {
        throw new ApiError(404, "User not found.");
    }

    user.passwordHash = newClientPasswordHash; 
    user.accountSalt = newAccountSalt;
    user.userEncryptedMVK = newUserEncryptedMVK;

    await user.save();
    await redisClient.del(redisKey);

    return res.status(200).json(
        new ApiResponse(200, {}, "Vault recovered and password reset successfully. You may now log in.")
    );
});