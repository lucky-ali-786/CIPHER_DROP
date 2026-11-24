import { User } from '../models/User.js'; // Ensure the import matches your actual file name
import { asyncHandler } from '../utils/asynchandler.js';
import { ApiError } from '../utils/apierror.js';
import jwt from 'jsonwebtoken';

export const VerifyJwt = asyncHandler(async (req, res, next) => {
    try {
        // FIX 1: Checks cookies first, then falls back to the Authorization header
        const token = 
            req.cookies?.accessToken || 
            req.header("Authorization")?.replace("Bearer ", "");
            
        if (!token) {
            throw new ApiError(401, "Unauthorized access. No token provided.");
        }
        const decodedToken = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decodedToken?._id).select("-passwordHash -recoveryShare1 -__v");
        
        if (!user) {
            throw new ApiError(401, "Invalid Access token. User not found.");
        }
        
        req.user = user;
        next();
    }
    catch (error) {
        throw new ApiError(401, error.message || "Invalid or expired token");
    }
});