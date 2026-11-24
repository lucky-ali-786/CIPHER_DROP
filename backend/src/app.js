import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { connection as redisClient } from './db/redis.js';
import userroutes from './routes/user.routes.js';
import filesroutes from './routes/files.routes.js';
import helmet from 'helmet';

const app = express();
app.use(helmet());

const cipherHeaders = [
    'Content-Type',
    'Authorization',
    'x-cipher-name',
    'x-cipher-mime',
    'x-cipher-size',
    'x-cipher-iv',
    'x-cipher-user-dek',
    'x-cipher-worker-dek'
];

app.use(cors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: cipherHeaders,
    exposedHeaders: cipherHeaders
}));

const globalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: process.env.NODE_ENV === 'production' ? 300 : 1000, 
    standardHeaders: true,
    legacyHeaders: false,
    store: new RedisStore({
        sendCommand: (...args) => redisClient.call(...args),
        prefix: 'rl:global:',
    }),
    message: { error: 'Too many requests. Please try again later.' }
});

app.use(cookieParser());
app.use('/api', globalLimiter);

// 🚨 THE FIX: Conditional Body Parsing
// Protects the zero-buffer upload stream while parsing JSON for auth routes
app.use((req, res, next) => {
    // If this is the file upload route, skip all parsers so the stream stays intact
    if (req.originalUrl.includes('/api/v1/files') && req.method === 'POST') {
        return next();
    }
    
    // Otherwise, parse standard JSON/URL-encoded bodies (for login, register, etc.)
    express.json({ limit: '100kb' })(req, res, (err) => {
        if (err) return next(err);
        express.urlencoded({ extended: true, limit: '100kb' })(req, res, next);
    });
});

app.use('/api/v1/user', userroutes);
app.use('/api/v1/files', filesroutes);

// ==========================================
// GLOBAL ERROR HANDLER & LOG SUPPRESSION
// ==========================================
app.use((err, req, res, next) => {
    // If headers have already been sent, pass it to the default Express handler
    if (res.headersSent) {
        return next(err);
    }

    const statusCode = err.statusCode || 500;
    const message = err.message || "Internal Server Error";
    const errors = err.errors || [];

    // SUPPRESS 4xx stacks (like 401 Unauthorized, 400 Bad Request, 404 Not Found)
    if (statusCode >= 500) {
        // Only print full stack traces for critical, unexpected 500+ server crashes
        console.error(`🔥 [Server Error 500] ${req.method} ${req.originalUrl}`);
        console.error(err.stack || err);
    } else {
        // Keep development terminal clean with a simple, single-line warning
        console.warn(`⚠️  [${statusCode} ${res.statusMessage || 'Client Error'}] ${req.method} ${req.originalUrl} - ${message}`);
    }

    // Send a clean, standardized JSON response to the client
    return res.status(statusCode).json({
        statusCode,
        data: null,
        success: false,
        message,
        errors,
    });
});

export default app;