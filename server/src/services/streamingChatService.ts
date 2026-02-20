/**
 * Real-time Streaming Chat Service
 * Orchestrates the complete streaming pipeline with LemonSlice Avatar
 * User Input → Memory → LLM Streaming → Forward to LemonSlice Session → WebRTC Avatar Video
 */

import { logger } from '../config/logger';
import { StreamingContext, StreamingMessage } from '../types/streaming';
import { LemonSliceSessionService } from './lemonSliceSessionService';
import { LLMService } from './llmService';
import { MemoryService } from './memoryService';

export type StreamingCallback = (message: StreamingMessage) => void;

export class StreamingChatService {
  private llmService: LLMService;
  private memoryService: MemoryService;
  private lemonSliceSession: LemonSliceSessionService | null = null;
  private activeStreams: Map<string, AbortController> = new Map();

  constructor(
    llmService: LLMService,
    memoryService: MemoryService,
    lemonSliceSession?: LemonSliceSessionService
  ) {
    this.llmService = llmService;
    this.memoryService = memoryService;
    this.lemonSliceSession = lemonSliceSession || null;
  }

  /**
   * Set or update the LemonSlice session (called when user authenticates)
   */
  setLemonSliceSession(session: LemonSliceSessionService): void {
    this.lemonSliceSession = session;
    logger.info('LemonSlice session attached to streaming service');
  }

  /**
   * Main streaming pipeline with LemonSlice avatar
   * Streams LLM response directly to avatar session for real-time animation
   */
  async *streamChatWithContext(
    userId: string,
    userMessage: string,
    conversationId: string
  ): AsyncGenerator<StreamingMessage> {
    const messageId = `msg_${Date.now()}`;
    const context: StreamingContext = {
      userId,
      conversationId,
      messageId,
      startTime: Date.now(),
      tokens: 0,
      abortController: new AbortController(),
    };

    // Store abort controller for interrupt handling
    this.activeStreams.set(messageId, context.abortController);

    try {
      // 1. Check if LemonSlice session is active
      if (!this.lemonSliceSession?.getSession().isActive) {
        yield {
          type: 'error',
          payload: { message: 'Avatar session not initialized' },
          timestamp: Date.now(),
        };
        return;
      }

      // 2. Emit streaming start event
      yield {
        type: 'stream_start',
        payload: { messageId, conversationId },
        timestamp: Date.now(),
      };

      // 3. Fetch conversation context from memory
      logger.debug('Fetching conversation context', { userId, conversationId });
      const conversationHistory = await this.memoryService.getConversationHistory(
        conversationId,
        10 // Last 10 messages
      );

      // Build messages array for LLM
      const messages = [
        ...conversationHistory,
        { role: 'user' as const, content: userMessage },
      ];

      // Save user message to memory
      await this.memoryService.saveMessage(conversationId, userId, 'user', userMessage);

      // 4. Stream LLM response token-by-token AND forward to LemonSlice in real-time
      let fullResponse = '';
      let tokenCount = 0;

      logger.info('Starting LLM streaming to avatar', { userId, messageId });

      // Create generator wrapper that sends tokens to LemonSlice
      const tokenGenerator = this.llmService.streamChat(messages, context.abortController);

      // Forward tokens to LemonSlice session stream
      for await (const textChunk of this.lemonSliceSession.streamText(
        tokenGenerator,
        context.abortController.signal
      )) {
        if (context.abortController.signal.aborted) {
          logger.info('Avatar stream aborted', { messageId });
          break;
        }

        fullResponse += textChunk.text;
        tokenCount++;
        context.tokens = tokenCount;

        // Emit LLM token for frontend tracking
        yield {
          type: 'llm_token',
          payload: {
            token: textChunk.text,
            index: tokenCount,
            partial: fullResponse,
            isFinal: textChunk.isFinal,
          },
          timestamp: Date.now(),
        };

        // Emit avatar activity state
        yield {
          type: 'avatar_state',
          payload: {
            mode: 'speaking',
            activity: 'streaming_response',
            timestamp: Date.now(),
          },
          timestamp: Date.now(),
        };
      }

      if (context.abortController.signal.aborted) {
        yield {
          type: 'stream_interrupted',
          payload: { messageId },
          timestamp: Date.now(),
        };
        return;
      }

      logger.info('Avatar stream complete', { messageId, tokens: tokenCount });

      // Save assistant response to memory
      await this.memoryService.saveMessage(
        conversationId,
        userId,
        'assistant',
        fullResponse,
        { tokenCount, duration: Date.now() - context.startTime }
      );

      // 5. Emit completion event
      yield {
        type: 'stream_complete',
        payload: {
          messageId,
          totalTokens: tokenCount,
          duration: Date.now() - context.startTime,
        },
        timestamp: Date.now(),
      };

      // Emit idle state
      yield {
        type: 'avatar_state',
        payload: {
          mode: 'idle',
          activity: 'listening',
          timestamp: Date.now(),
        },
        timestamp: Date.now(),
      };

    } catch (error) {
      logger.error('Streaming chat error', { error, messageId });
      yield {
        type: 'error',
        payload: { message: error instanceof Error ? error.message : 'Unknown error' },
        timestamp: Date.now(),
      };
    } finally {
      // Cleanup
      this.activeStreams.delete(messageId);
    }
  }

  /**
   * Interrupt active stream
   */
  async interrupt(messageId: string): Promise<void> {
    const controller = this.activeStreams.get(messageId);
    if (controller) {
      controller.abort();
      logger.info('Stream interrupted', { messageId });

      // Notify LemonSlice session to interrupt
      if (this.lemonSliceSession) {
        await this.lemonSliceSession.interrupt();
      }
    }
  }

  /**
   * Interrupt all active streams
   */
  async interruptAllStreams(): Promise<void> {
    for (const [messageId, controller] of this.activeStreams) {
      controller.abort();
      logger.info('Stream aborted during shutdown', { messageId });
    }
    this.activeStreams.clear();
  }

  /**
   * Get active stream count (for monitoring)
   */
  getActiveStreamCount(): number {
    return this.activeStreams.size;
  }
}

