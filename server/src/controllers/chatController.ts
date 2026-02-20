import { Request, Response } from 'express';
import { AuthRequest } from '../middlewares/auth';
import { sendSuccess, sendError } from '../utils/response';
import { query, queryOne } from '../config/database';
import { logger } from '../config/logger';

export async function sendMessage(req: AuthRequest, res: Response) {
  try {
    if (!req.userId) {
      return sendError(res, 'UNAUTHORIZED', 'User not authenticated', 401);
    }

    const { content } = req.body;
    if (!content || typeof content !== 'string') {
      return sendError(res, 'INVALID_INPUT', 'Message content required', 400);
    }

    // Store user message
    const messageId = `msg_${Date.now()}`;
    await query(
      'INSERT INTO messages (id, user_id, role, content, created_at) VALUES ($1, $2, $3, $4, NOW())',
      [messageId, req.userId, 'user', content]
    );

    logger.info('Message stored', { userId: req.userId, messageId });

    // TODO: Integrate with LLM and LemonSlice here
    // For now, return acknowledgment
    return sendSuccess(res, { messageId, status: 'received' }, 201);
  } catch (error) {
    logger.error('Send message error', { error });
    return sendError(res, 'MESSAGE_FAILED', 'Failed to send message', 500);
  }
}

export async function getMessages(req: AuthRequest, res: Response) {
  try {
    if (!req.userId) {
      return sendError(res, 'UNAUTHORIZED', 'User not authenticated', 401);
    }

    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    const messages = await query(
      'SELECT id, user_id, role, content, created_at FROM messages WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3',
      [req.userId, limit, offset]
    );

    return sendSuccess(res, { messages });
  } catch (error) {
    logger.error('Get messages error', { error });
    return sendError(res, 'FETCH_FAILED', 'Failed to fetch messages', 500);
  }
}

export async function searchMemory(req: AuthRequest, res: Response) {
  try {
    if (!req.userId) {
      return sendError(res, 'UNAUTHORIZED', 'User not authenticated', 401);
    }

    const query_text = req.query.q as string;
    if (!query_text) {
      return sendError(res, 'INVALID_INPUT', 'Search query required', 400);
    }

    // TODO: Implement semantic search with pgvector
    const results = await query(
      'SELECT id, content, metadata, created_at FROM memory_embeddings WHERE user_id = $1 LIMIT 10',
      [req.userId]
    );

    return sendSuccess(res, { results });
  } catch (error) {
    logger.error('Search memory error', { error });
    return sendError(res, 'SEARCH_FAILED', 'Failed to search memory', 500);
  }
}
