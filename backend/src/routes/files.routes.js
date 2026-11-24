import { Router } from 'express';
import {
    getWorkerPublicKey,
    uploadEncryptedFile,
    getUserFiles,
    downloadEncryptedFile,
    deleteUserFile
} from '../controllers/files.controllers.js';
import { VerifyJwt } from '../middlewares/user_authorization.js';
const router = Router();
router.use(VerifyJwt);
router.get('/worker-public-key', getWorkerPublicKey);
router.route('/')
    .get(getUserFiles)
    .post(uploadEncryptedFile);
router.route('/:fileId')
    .get(downloadEncryptedFile)
    .delete(deleteUserFile);

export default router;