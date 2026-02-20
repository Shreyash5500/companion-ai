import { Router } from 'express';
import { authMiddleware } from '../middlewares/auth';
import {
  getSubscription,
  createCheckoutSession,
  cancelSubscription,
  getUsage,
} from '../controllers/subscriptionController';

const router = Router();

// Routes
router.get('/', authMiddleware, getSubscription);
router.post('/checkout', authMiddleware, createCheckoutSession);
router.post('/cancel', authMiddleware, cancelSubscription);
router.get('/usage', authMiddleware, getUsage);

export default router;
