import { Router } from 'express';
import { authMiddleware } from '../middlewares/auth';
import { getProfile, updateProfile, getStats } from '../controllers/profileController';

const router = Router();

// Routes
router.get('/me', authMiddleware, getProfile);
router.put('/me', authMiddleware, updateProfile);
router.get('/stats', authMiddleware, getStats);

export default router;
