import { Request, Response } from 'express';
import { AuthRequest } from '../middlewares/auth';
import { sendSuccess, sendError } from '../utils/response';
import { query, queryOne } from '../config/database';
import { logger } from '../config/logger';

export async function getMemory(req: AuthRequest, res: Response) {
  try {
    if (!req.userId) {
      return sendError(res, 'UNAUTHORIZED', 'User not authenticated', 401);
    }

    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    const memories = await query(
      'SELECT id, user_id, content, metadata, created_at FROM memory_embeddings WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3',
      [req.userId, limit, offset]
    );

    return sendSuccess(res, { memories });
  } catch (error) {
    logger.error('Get memory error', { error });
    return sendError(res, 'FETCH_FAILED', 'Failed to fetch memories', 500);
  }
}

export async function createMemory(req: AuthRequest, res: Response) {
  try {
    if (!req.userId) {
      return sendError(res, 'UNAUTHORIZED', 'User not authenticated', 401);
    }

    const { content, metadata } = req.body;
    if (!content) {
      return sendError(res, 'INVALID_INPUT', 'Memory content required', 400);
    }

    const memoryId = `mem_${Date.now()}`;
    // TODO: Generate embedding for content
    
    await query(
      'INSERT INTO memory_embeddings (id, user_id, content, metadata, created_at) VALUES ($1, $2, $3, $4, NOW())',
      [memoryId, req.userId, content, JSON.stringify(metadata || {})]
    );

    logger.info('Memory created', { userId: req.userId, memoryId });

    return sendSuccess(res, { memoryId }, 201);
  } catch (error) {
    logger.error('Create memory error', { error });
    return sendError(res, 'CREATE_FAILED', 'Failed to create memory', 500);
  }
}

export async function deleteMemory(req: AuthRequest, res: Response) {
  try {
    if (!req.userId) {
      return sendError(res, 'UNAUTHORIZED', 'User not authenticated', 401);
    }

    const { id } = req.params;

    // Verify ownership
    const memory = await queryOne(
      'SELECT id FROM memory_embeddings WHERE id = $1 AND user_id = $2',
      [id, req.userId]
    );

    if (!memory) {
      return sendError(res, 'NOT_FOUND', 'Memory not found', 404);
    }

    await query('DELETE FROM memory_embeddings WHERE id = $1', [id]);

    logger.info('Memory deleted', { userId: req.userId, memoryId: id });

    return sendSuccess(res, { deleted: true });
  } catch (error) {
    logger.error('Delete memory error', { error });
    return sendError(res, 'DELETE_FAILED', 'Failed to delete memory', 500);
  }
}

export async function searchSemantic(req: AuthRequest, res: Response) {
  try {
    if (!req.userId) {
      return sendError(res, 'UNAUTHORIZED', 'User not authenticated', 401);
    }

    const query_text = req.query.q as string;
    if (!query_text) {
      return sendError(res, 'INVALID_INPUT', 'Search query required', 400);
    }

    // TODO: Generate embedding for query, use pgvector similarity search
    const results = await query(
      'SELECT id, content, metadata FROM memory_embeddings WHERE user_id = $1 LIMIT 10',
      [req.userId]
    );

    return sendSuccess(res, { results });
  } catch (error) {
    logger.error('Semantic search error', { error });
    return sendError(res, 'SEARCH_FAILED', 'Failed to search', 500);
  }
}
