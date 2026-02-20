import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../utils/auth';
import { logger } from '../config/logger';

export interface AuthRequest extends Request {
  userId?: string;
  email?: string;
  user?: { userId: string; email: string };
}

export function authMiddleware(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing or invalid authorization header' });
    }

    const token = authHeader.slice(7);
    const payload = verifyAccessToken(token);

    if (!payload) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    req.userId = payload.userId;
    req.email = payload.email;
    req.user = { userId: payload.userId, email: payload.email };

    next();
  } catch (error) {
    logger.error('Auth middleware error', { error });
    return res.status(500).json({ error: 'Internal server error' });
  }
}

export function optionalAuthMiddleware(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next();
    }

    const token = authHeader.slice(7);
    const payload = verifyAccessToken(token);

    if (payload) {
      req.userId = payload.userId;
      req.email = payload.email;
      req.user = { userId: payload.userId, email: payload.email };
    }

    next();
  } catch (error) {
    logger.error('Optional auth middleware error', { error });
    next();
  }
}
