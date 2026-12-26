import { Router } from 'express';
import { getUploadedFile } from '../controller/file.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/:folder/:filename', authenticate, getUploadedFile);

export default router;
