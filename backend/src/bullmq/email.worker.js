import '../loadenv.js'
import { Worker } from 'bullmq';
import nodemailer from 'nodemailer';
import { connection } from '../db/redis.js';
const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
        user: process.env.ADMIN_EMAIL,
        pass: process.env.PASSWORD,
    },
});
export const emailWorker = new Worker(
    'email-queue',
    async (job) => {
        const { email, subject, message } = job.data;

        if (!email || !message?.htmlTemplate) {
            throw new Error(`Invalid email job payload for Job ID: ${job.id}`);
        }

        const mailOptions = {
            from: `"CipherDrop Vault" <${process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER}>`,
            to: email,
            subject: subject || 'CipherDrop Security Verification Code',
            html: message.htmlTemplate,
        };

        const info = await transporter.sendMail(mailOptions);
        return { messageId: info.messageId };
    },
    {
        connection,
        concurrency: 5, // Process up to 5 emails simultaneously
    }
);

emailWorker.on('completed', (job) => {
    console.log(`📧 [Email Worker] Job ${job.id} delivered to ${job.data.email}`);
});

emailWorker.on('failed', (job, err) => {
    console.error(`❌ [Email Worker] Job ${job?.id} failed:`, err.message);
});