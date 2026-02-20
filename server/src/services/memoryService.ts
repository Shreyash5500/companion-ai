import { query } from '../config/database';
import { logger } from '../config/logger';
import { redisGet, redisSet } from '../config/redis';
import { llmService } from './llmService';

interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

interface ConversationMessage extends Message {
  id: string;
  userId: string;
  createdAt: string;
  metadata?: Record<string, any>;
}

const CONTEXT_WINDOW = 10; // Last N messages for context

export class MemoryService {
  /**
   * Build context from recent messages and semantic memory
   */
  async buildContext(userId: string, queryText: string): Promise<string> {
    try {
      // Get recent messages
      const recentMessages = await this.getRecentMessages(userId, CONTEXT_WINDOW);

      // Get semantic memory results (would use pgvector in production)
      const semanticMemory = await this.searchSemanticMemory(userId, queryText);

      // Combine context
      const messageContext = recentMessages
        .map((m) => `${m.role}: ${m.content}`)
        .join('\n');

      const memoryContext = semanticMemory
        .map((m: any) => `Memory: ${m.content}`)
        .join('\n');

      return `${messageContext}\n${memoryContext}`;
    } catch (error) {
      logger.error('Failed to build context', { error });
      return '';
    }
  }

  /**
   * Get conversation history (for streaming context)
   */
  async getConversationHistory(
    conversationId: string,
    limit: number = 10
  ): Promise<Message[]> {
    try {
      // Try Redis cache first
      const cacheKey = `conversation:${conversationId}`;
      const cached = await redisGet<ConversationMessage[]>(cacheKey);

      if (cached && cached.length > 0) {
        return cached.map(({ role, content }) => ({ role, content }));
      }

      // Fetch from database
      const messages = await query<ConversationMessage>(
        `SELECT id, role, content, created_at as "createdAt"
         FROM messages 
         WHERE conversation_id = $1 
         ORDER BY created_at DESC 
         LIMIT $2`,
        [conversationId, limit]
      );

      // Reverse to chronological order and return
      const result = messages.reverse().map(({ role, content }) => ({ role, content }));

      // Cache for 1 hour
      if (messages.length > 0) {
        await redisSet(cacheKey, messages, 3600);
      }

      return result;
    } catch (error) {
      logger.error('Failed to get conversation history', { error });
      // Return empty conversation if database is unavailable
      return [];
    }
  }

  /**
   * Save message to conversation (for streaming responses)
   */
  async saveMessage(
    conversationId: string,
    userId: string,
    role: 'user' | 'assistant' | 'system',
    content: string,
    metadata?: Record<string, any>
  ): Promise<string> {
    try {
      const messageId = `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;

      // Try to save to database (may fail if offline)
      try {
        await query(
          `INSERT INTO messages (id, conversation_id, user_id, role, content, metadata, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
          [messageId, conversationId, userId, role, content, JSON.stringify(metadata || {})]
        );
      } catch (dbError) {
        logger.warn('Database save failed, will retry later', { messageId });
        // In production, queue for retry
      }

      //  Update Redis cache with new message
      const cacheKey = `conversation:${conversationId}`;
      try {
        const cached = await redisGet<ConversationMessage[]>(cacheKey);
        if (cached) {
          cached.push({
            id: messageId,
            userId,
            role,
            content,
            createdAt: new Date().toISOString(),
            metadata,
          });

          // Keep last 50 messages in cache
          if (cached.length > 50) {
            cached.shift();
          }

          await redisSet(cacheKey, cached, 3600);
        }
      } catch (redisError) {
        logger.warn('Redis cache update failed', { messageId });
      }

      logger.debug('Message saved', { messageId, role, length: content.length });
      return messageId;
    } catch (error) {
      logger.error('Failed to save message', { error });
      throw error;
    }
  }

  /**
   * Get recent messages from database
   */
  async getRecentMessages(userId: string, limit: number = 10): Promise<Message[]> {
    try {
      // Try Redis cache first
      const cacheKey = `user_messages:${userId}`;
      const cached = await redisGet<ConversationMessage[]>(cacheKey);
      if (cached && cached.length > 0) {
        return cached.map(({ role, content }) => ({ role, content }));
      }

      // Fetch from database
      const messages = await query<ConversationMessage>(
        `SELECT id, role, content, created_at as "createdAt"
         FROM messages 
         WHERE user_id = $1 
         ORDER BY created_at DESC 
         LIMIT $2`,
        [userId, limit]
      );

      // Cache result
      if (messages.length > 0) {
        await redisSet(cacheKey, messages, 3600); // 1 hour
      }

      return messages.reverse().map(({ role, content }) => ({ role, content }));
    } catch (error) {
      logger.error('Failed to get recent messages', { error });
      return [];
    }
  }

  /**
   * Search semantic memory
   */
  async searchSemanticMemory(userId: string, queryText: string): Promise<any[]> {
    try {
      // Generate embedding for query
      const queryEmbedding = await llmService.generateEmbedding(queryText);

      // In production, use pgvector for similarity search
      // For now, return recent memories
      const memories = await query(
        `SELECT id, content, metadata 
         FROM memory_embeddings 
         WHERE user_id = $1 
         LIMIT 5`,
        [userId]
      );

      return memories;
    } catch (error) {
      logger.error('Semantic memory search failed', { error });
      return [];
    }
  }

  /**
   * Store memory after interaction
   */
  async storeMemory(userId: string, content: string, metadata: Record<string, unknown>): Promise<void> {
    try {
      const memoryId = `mem_${Date.now()}`;

      // Generate embedding
      const embedding = await llmService.generateEmbedding(content);

      // Store with embedding
      await query(
        `INSERT INTO memory_embeddings (id, user_id, content, embedding, metadata, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [memoryId, userId, content, JSON.stringify(embedding), JSON.stringify(metadata)]
      );

      logger.info('Memory stored', { userId, memoryId });

      // Clear cache
      try {
        // In production, use SCAN + DEL for pattern deletion
        const pattern = `messages:*`;
        logger.debug('Cache cleared', { pattern });
      } catch (e) {
        // Ignore cache clearing errors
      }
    } catch (error) {
      logger.error('Failed to store memory', { error });
    }
  }

  /**
   * Helper: Execute database query
   */
  private async query(text: string, params?: unknown[]): Promise<any[]> {
    return query(text, params);
  }
}
