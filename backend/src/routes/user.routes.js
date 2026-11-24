import { Router } from 'express';
import { VerifyJwt } from '../middlewares/user_authorization.js';
import {
    getAccountSalt,
    requestRegistrationOtp,
    registerUser,
    loginUser,
    logoutUser,
    getCurrentUser,
    rotatePassword,
    forgotPasswordRequest,
    verifyRecoveryOtp,
    resetPassword
} from '../controllers/user.controllers.js'; // Adjust import path/names if necessary

const router = Router();

// ==========================================
// 1. PUBLIC ROUTES (No token required)
// ==========================================
router.get('/salt', getAccountSalt);
router.post('/request-otp', requestRegistrationOtp);
router.post('/register', registerUser);
router.post('/login', loginUser);
router.post('/forgot-password', forgotPasswordRequest);
router.post('/verify-recovery-otp', verifyRecoveryOtp);
router.post('/reset-password', resetPassword);


// ==========================================
// 2. PROTECTED ROUTES (Token required)
// ==========================================
// 🚨 Applying VerifyJwt here ensures it ONLY affects the routes below this line
router.use(VerifyJwt);
router.get('/me', getCurrentUser);
router.post('/logout', logoutUser);
router.put('/rotate-password', rotatePassword);

export default router;