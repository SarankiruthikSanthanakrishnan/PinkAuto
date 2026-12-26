import { Router } from 'express';
import {
  signup,
  login,
  reverifyFace,
  getMe,
  logout,
} from '../controller/auth.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { uploadFaceImage } from '../middleware/upload.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { signupSchema, loginSchema } from '../validators/auth.validator.js';

const router = Router();

// Public auth routes
router.post('/signup', uploadFaceImage, validate({ body: signupSchema }), signup);
router.post('/login', validate({ body: loginSchema }), login);
router.post('/logout', logout);

// Authenticated auth routes
router.get('/me', authenticate, getMe);
router.post('/face-verify', authenticate, uploadFaceImage, reverifyFace);

export default router;
