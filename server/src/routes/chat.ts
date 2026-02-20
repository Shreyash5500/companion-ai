import { Router } from 'express';
import { z } from 'zod';
import { authMiddleware } from '../middlewares/auth';
import { sendMessage, getMessages, searchMemory } from '../controllers/chatController';

const router = Router();

// Validation schemas
export const messageSchema = z.object({
  content: z.string().min(1).max(4000),
  messageId: z.string().optional(),
});

// Routes
router.post('/message', authMiddleware, sendMessage);
router.get('/messages', authMiddleware, getMessages);
router.get('/search-memory', authMiddleware, searchMemory);

export default router;
