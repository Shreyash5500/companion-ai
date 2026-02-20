import { Request, Response } from 'express';
import { sendSuccess, sendError } from '../utils/response';
import { registerSchema, loginSchema, refreshSchema } from '../routes/auth';
import { hashPassword, verifyPassword, generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../utils/auth';
import { query, queryOne } from '../config/database';
import { redisSet, redisGet } from '../config/redis';
import { logger } from '../config/logger';

export async function register(req: Request, res: Response) {
  try {
    const { email, password, name } = registerSchema.parse(req.body);

    // Check if user exists
    const existingUser = await queryOne(
      'SELECT id FROM users WHERE email = $1',
      [email]
    );

    if (existingUser) {
      return sendError(res, 'USER_EXISTS', 'Email already registered', 409);
    }

    // Hash password and create user
    const hashedPassword = await hashPassword(password);
    const userId = `user_${Date.now()}`;

    await query(
      'INSERT INTO users (id, email, password_hash, created_at) VALUES ($1, $2, $3, NOW())',
      [userId, email, hashedPassword]
    );

    logger.info('User registered', { userId, email });

    // Generate tokens
    const accessToken = generateAccessToken({ userId, email });
    const refreshToken = generateRefreshToken({ userId, email });

    // Store refresh token in Redis
    await redisSet(`refresh_token:${userId}`, refreshToken, 7 * 24 * 60 * 60); // 7 days

    return sendSuccess(res, { accessToken, refreshToken, userId, email }, 201);
  } catch (error) {
    logger.error('Registration error', { error });
    return sendError(res, 'REGISTRATION_FAILED', 'Failed to register user', 500);
  }
}

export async function login(req: Request, res: Response) {
  try {
    const { email, password } = loginSchema.parse(req.body);

    // Find user
    const user = await queryOne<{ id: string; email: string; password_hash: string }>(
      'SELECT id, email, password_hash FROM users WHERE email = $1',
      [email]
    );

    if (!user) {
      return sendError(res, 'INVALID_CREDENTIALS', 'Invalid email or password', 401);
    }

    // Verify password
    const isValid = await verifyPassword(password, user.password_hash);
    if (!isValid) {
      return sendError(res, 'INVALID_CREDENTIALS', 'Invalid email or password', 401);
    }

    logger.info('User logged in', { userId: user.id, email });

    // Generate tokens
    const accessToken = generateAccessToken({ userId: user.id, email: user.email });
    const refreshToken = generateRefreshToken({ userId: user.id, email: user.email });

    // Store refresh token in Redis
    await redisSet(`refresh_token:${user.id}`, refreshToken, 7 * 24 * 60 * 60);

    return sendSuccess(res, { accessToken, refreshToken, userId: user.id, email: user.email });
  } catch (error) {
    logger.error('Login error', { error });
    return sendError(res, 'LOGIN_FAILED', 'Failed to login', 500);
  }
}

export async function refresh(req: Request, res: Response) {
  try {
    const { refreshToken } = refreshSchema.parse(req.body);

    // Verify refresh token
    const payload = verifyRefreshToken(refreshToken);
    if (!payload) {
      return sendError(res, 'INVALID_TOKEN', 'Invalid or expired refresh token', 401);
    }

    // Check if token is in Redis (blacklist check)
    const storedToken = await redisGet<string>(`refresh_token:${payload.userId}`);
    if (storedToken !== refreshToken) {
      return sendError(res, 'INVALID_TOKEN', 'Refresh token mismatch', 401);
    }

    // Generate new tokens
    const newAccessToken = generateAccessToken({
      userId: payload.userId,
      email: payload.email,
    });
    const newRefreshToken = generateRefreshToken({
      userId: payload.userId,
      email: payload.email,
    });

    // Update refresh token in Redis
    await redisSet(`refresh_token:${payload.userId}`, newRefreshToken, 7 * 24 * 60 * 60);

    return sendSuccess(res, {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    });
  } catch (error) {
    logger.error('Token refresh error', { error });
    return sendError(res, 'REFRESH_FAILED', 'Failed to refresh token', 500);
  }
}
