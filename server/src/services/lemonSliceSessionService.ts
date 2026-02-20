import { EventEmitter } from 'events';
import { logger } from '../config/logger';

/**
 * LemonSlice Real-Time Avatar Session Service
 * Manages WebRTC peer connections and text streaming to LemonSlice avatar engine
 * 
 * Flow:
 * 1. Initialize session when user connects
 * 2. Exchange SDP offer/answer for WebRTC peer connection
 * 3. Stream LLM-generated text tokens in real-time
 * 4. LemonSlice handles all avatar animation/lip-sync locally
 * 5. Frontend receives WebRTC video/audio stream
 */

export interface LemonSliceSessionConfig {
  apiKey: string;
  apiUrl: string;
  avatarId: string;
  userId: string;
  conversationId: string;
}

export interface LemonSliceSDPOffer {
  sdp: string;
  type: 'offer';
}

export interface LemonSliceSDPAnswer {
  sdp: string;
  type: 'answer';
}

export interface TextStreamMessage {
  type: 'text_stream';
  text: string;
  isFinal: boolean;
}

export class LemonSliceSessionService extends EventEmitter {
  private sessionId: string | null = null;
  private sessionToken: string | null = null;
  private config: LemonSliceSessionConfig;
  private isActive = false;
  private currentStreamAbortSignal: AbortSignal | null = null;

  constructor(config: LemonSliceSessionConfig) {
    super();
    this.config = config;
  }

  /**
   * Initialize a new avatar session with LemonSlice
   * Returns SDP offer for WebRTC peer connection
   */
  async initializeSession(): Promise<LemonSliceSDPOffer> {
    try {
      const response = await fetch(`${this.config.apiUrl}/sessions/initialize`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          avatarId: this.config.avatarId,
          userId: this.config.userId,
          conversationId: this.config.conversationId,
          videoCodec: 'H264',
          audioCodec: 'OPUS',
        }),
      });

      if (!response.ok) {
        throw new Error(`LemonSlice API error: ${response.status}`);
      }

      const data = await response.json();
      this.sessionId = data.sessionId;
      this.sessionToken = data.sessionToken;
      this.isActive = true;

      logger.info('LemonSlice session initialized', {
        sessionId: this.sessionId,
        userId: this.config.userId,
      });

      // Emit session ready event
      this.emit('session_ready', {
        sessionId: this.sessionId,
        offer: data.sdpOffer,
      });

      return {
        sdp: data.sdpOffer,
        type: 'offer',
      };
    } catch (error) {
      logger.error('Failed to initialize LemonSlice session', { error });
      this.isActive = false;
      throw error;
    }
  }

  /**
   * Complete WebRTC handshake with SDP answer from client
   */
  async completeHandshake(sdpAnswer: string): Promise<void> {
    if (!this.sessionId) {
      throw new Error('Session not initialized');
    }

    try {
      const response = await fetch(
        `${this.config.apiUrl}/sessions/${this.sessionId}/answer`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.sessionToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            sdpAnswer,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(`Failed to complete handshake: ${response.status}`);
      }

      logger.info('WebRTC handshake completed', { sessionId: this.sessionId });
      this.emit('handshake_complete');
    } catch (error) {
      logger.error('WebRTC handshake failed', { error });
      throw error;
    }
  }

  /**
   * Stream text tokens to avatar in real-time
   * LemonSlice handles lip-sync and animation locally
   */
  async *streamText(
    textGenerator: AsyncGenerator<string, void, unknown>,
    abortSignal?: AbortSignal
  ): AsyncGenerator<TextStreamMessage, void, unknown> {
    if (!this.sessionId) {
      throw new Error('Session not initialized');
    }

    this.currentStreamAbortSignal = abortSignal;
    let buffer = '';
    let tokenCount = 0;

    try {
      for await (const token of textGenerator) {
        if (abortSignal?.aborted) {
          logger.info('Text stream aborted', { sessionId: this.sessionId });
          break;
        }

        buffer += token;
        tokenCount++;

        // Send tokens in small chunks for responsive lip-sync
        // LemonSlice processes chunks incrementally
        if (buffer.length >= 10 || token.includes(' ')) {
          await this.sendTextChunk(buffer, false);
          yield {
            type: 'text_stream',
            text: buffer,
            isFinal: false,
          };
          buffer = '';
        }
      }

      // Send final chunk
      if (buffer.length > 0) {
        await this.sendTextChunk(buffer, true);
        yield {
          type: 'text_stream',
          text: buffer,
          isFinal: true,
        };
      } else if (tokenCount > 0) {
        // Signal end of stream
        await this.sendTextChunk('', true);
        yield {
          type: 'text_stream',
          text: '',
          isFinal: true,
        };
      }

      logger.info('Text stream completed', {
        sessionId: this.sessionId,
        tokenCount,
      });
    } catch (error) {
      if (error instanceof Error && error.message !== 'Aborted') {
        logger.error('Text streaming error', { error });
      }
      throw error;
    }
  }

  /**
   * Send text chunk to LemonSlice for processing
   * Private method called by streamText
   */
  private async sendTextChunk(
    text: string,
    isFinal: boolean
  ): Promise<void> {
    if (!this.sessionId) {
      throw new Error('Session not initialized');
    }

    try {
      const response = await fetch(
        `${this.config.apiUrl}/sessions/${this.sessionId}/text`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.sessionToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            text,
            isFinal,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(`Text chunk send failed: ${response.status}`);
      }

      logger.debug('Text chunk sent', {
        sessionId: this.sessionId,
        length: text.length,
        isFinal,
      });
    } catch (error) {
      logger.error('Failed to send text chunk', { error });
      throw error;
    }
  }

  /**
   * Interrupt current stream (abort LLM generation and stop text to avatar)
   */
  async interrupt(): Promise<void> {
    logger.info('Interrupting LemonSlice stream', { sessionId: this.sessionId });

    // Signal abort to text generator
    if (this.currentStreamAbortSignal) {
      // Note: AbortSignal is read-only, interrupt is handled by AbortController
      logger.debug('Stream abort signal set');
    }

    // Send interrupt signal to LemonSlice
    if (this.sessionId) {
      try {
        await fetch(`${this.config.apiUrl}/sessions/${this.sessionId}/interrupt`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.sessionToken}`,
            'Content-Type': 'application/json',
          },
        });
      } catch (error) {
        logger.warn('Failed to send interrupt to LemonSlice', { error });
      }
    }

    this.emit('stream_interrupted');
  }

  /**
   * Close the session and clean up WebRTC connection
   */
  async closeSession(): Promise<void> {
    if (!this.sessionId) {
      return;
    }

    try {
      await fetch(`${this.config.apiUrl}/sessions/${this.sessionId}/close`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.sessionToken}`,
          'Content-Type': 'application/json',
        },
      });

      logger.info('LemonSlice session closed', { sessionId: this.sessionId });
    } catch (error) {
      logger.warn('Failed to close LemonSlice session', { error });
    }

    this.sessionId = null;
    this.sessionToken = null;
    this.isActive = false;
    this.emit('session_closed');
  }

  /**
   * Get current session status
   */
  getSession(): {
    sessionId: string | null;
    isActive: boolean;
    userId: string;
    conversationId: string;
  } {
    return {
      sessionId: this.sessionId,
      isActive: this.isActive,
      userId: this.config.userId,
      conversationId: this.config.conversationId,
    };
  }
}
