import { Request, Response } from 'express';
import { AuthRequest } from '../middlewares/auth';
import { sendSuccess, sendError } from '../utils/response';
import { query, queryOne } from '../config/database';
import { logger } from '../config/logger';

export async function getSubscription(req: AuthRequest, res: Response) {
  try {
    if (!req.userId) {
      return sendError(res, 'UNAUTHORIZED', 'User not authenticated', 401);
    }

    const subscription = await queryOne(
      'SELECT id, user_id, tier, status, expires_at, created_at FROM subscriptions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
      [req.userId]
    );

    if (!subscription) {
      return sendSuccess(res, {
        tier: 'free',
        status: 'active',
        expiresAt: null,
      });
    }

    return sendSuccess(res, subscription);
  } catch (error) {
    logger.error('Get subscription error', { error });
    return sendError(res, 'FETCH_FAILED', 'Failed to fetch subscription', 500);
  }
}

export async function createCheckoutSession(req: AuthRequest, res: Response) {
  try {
    if (!req.userId) {
      return sendError(res, 'UNAUTHORIZED', 'User not authenticated', 401);
    }

    const { tier } = req.body;
    if (!tier || !['pro', 'enterprise'].includes(tier)) {
      return sendError(res, 'INVALID_INPUT', 'Invalid subscription tier', 400);
    }

    // TODO: Integrate with Stripe
    logger.info('Checkout session initiated', { userId: req.userId, tier });

    return sendSuccess(res, {
      checkoutUrl: 'https://stripe.com/checkout/session...',
      sessionId: `session_${Date.now()}`,
    });
  } catch (error) {
    logger.error('Create checkout session error', { error });
    return sendError(res, 'CHECKOUT_FAILED', 'Failed to create checkout session', 500);
  }
}

export async function cancelSubscription(req: AuthRequest, res: Response) {
  try {
    if (!req.userId) {
      return sendError(res, 'UNAUTHORIZED', 'User not authenticated', 401);
    }

    // TODO: Integrate with Stripe to cancel subscription
    await query(
      'UPDATE subscriptions SET status = $1 WHERE user_id = $2',
      ['cancelled', req.userId]
    );

    logger.info('Subscription cancelled', { userId: req.userId });

    return sendSuccess(res, { cancelled: true });
  } catch (error) {
    logger.error('Cancel subscription error', { error });
    return sendError(res, 'CANCEL_FAILED', 'Failed to cancel subscription', 500);
  }
}

export async function getUsage(req: AuthRequest, res: Response) {
  try {
    if (!req.userId) {
      return sendError(res, 'UNAUTHORIZED', 'User not authenticated', 401);
    }

    const usage = await queryOne(
      'SELECT tokens_used, messages_count FROM usage_metrics WHERE user_id = $1 AND date = CURRENT_DATE',
      [req.userId]
    );

    return sendSuccess(res, {
      tokensUsed: usage?.tokens_used || 0,
      messagesCount: usage?.messages_count || 0,
      limit: 100000, // Plan-based limit
    });
  } catch (error) {
    logger.error('Get usage error', { error });
    return sendError(res, 'FETCH_FAILED', 'Failed to fetch usage', 500);
  }
}
