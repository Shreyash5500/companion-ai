import { Request, Response } from 'express';
import { AuthRequest } from '../middlewares/auth';
import { sendSuccess, sendError } from '../utils/response';
import { query, queryOne } from '../config/database';
import { logger } from '../config/logger';

export async function getProfile(req: AuthRequest, res: Response) {
  try {
    if (!req.userId) {
      return sendError(res, 'UNAUTHORIZED', 'User not authenticated', 401);
    }

    const user = await queryOne(
      'SELECT id, email, created_at FROM users WHERE id = $1',
      [req.userId]
    );

    if (!user) {
      return sendError(res, 'NOT_FOUND', 'User not found', 404);
    }

    return sendSuccess(res, user);
  } catch (error) {
    logger.error('Get profile error', { error });
    return sendError(res, 'FETCH_FAILED', 'Failed to fetch profile', 500);
  }
}

export async function updateProfile(req: AuthRequest, res: Response) {
  try {
    if (!req.userId) {
      return sendError(res, 'UNAUTHORIZED', 'User not authenticated', 401);
    }

    const { preferences, avatarMode } = req.body;

    // TODO: Store preferences in database
    logger.info('Profile updated', { userId: req.userId });

    return sendSuccess(res, { updated: true });
  } catch (error) {
    logger.error('Update profile error', { error });
    return sendError(res, 'UPDATE_FAILED', 'Failed to update profile', 500);
  }
}

export async function getStats(req: AuthRequest, res: Response) {
  try {
    if (!req.userId) {
      return sendError(res, 'UNAUTHORIZED', 'User not authenticated', 401);
    }

    const stats = await queryOne(
      'SELECT COUNT(*) as total_messages FROM messages WHERE user_id = $1',
      [req.userId]
    );

    return sendSuccess(res, {
      totalMessages: stats?.total_messages || 0,
      totalInteractions: 0,
      focusTime: 0,
    });
  } catch (error) {
    logger.error('Get stats error', { error });
    return sendError(res, 'FETCH_FAILED', 'Failed to fetch stats', 500);
  }
}
