import WebSocket from 'ws';
import { logger } from '../config/logger';
import { LemonSliceSessionService } from '../services/lemonSliceSessionService';
import { StreamingChatService } from '../services/streamingChatService';

interface ClientMessage {
  type: string;
  payload?: any;
}

interface ConnectedClient {
  ws: WebSocket;
  userId?: string;
  conversationId?: string;
  lemonSliceSession?: LemonSliceSessionService;
  messageId?: string;
}

/**
 * WebSocket Handler for Real-Time Streaming with LemonSlice Avatar
 * 
 * Message Flow:
 * 1. auth → Initialize user session, create LemonSlice avatar session
 * 2. init_avatar → Exchange WebRTC SDP offer/answer
 * 3. stream_message → Generate LLM response, forward tokens to avatar
 * 4. interrupt → Stop stream, avatar returns to idle
 * 5. disconnect → Clean up session
 */
export class WebSocketStreamingHandler {
  private streamingChatService: StreamingChatService;
  private clients: Map<string, ConnectedClient> = new Map();
  private heartbeatInterval: NodeJS.Timeout | null = null;

  constructor(streamingChatService: StreamingChatService) {
    this.streamingChatService = streamingChatService;
  }

  /**
   * Handle new WebSocket connection
   */
  onConnection(ws: WebSocket, req: any): void {
    const clientId = `${Date.now()}_${Math.random()}`;

    logger.info('New WebSocket connection', { clientId });

    const client: ConnectedClient = {
      ws,
    };

    this.clients.set(clientId, client);

    // Handle incoming messages
    ws.on('message', (data: string) => {
      try {
        const message: ClientMessage = JSON.parse(data);
        this.handleMessage(clientId, client, message);
      } catch (error) {
        logger.error('Invalid message format', { error, clientId });
        this.sendToClient(ws, {
          type: 'error',
          payload: { message: 'Invalid message format' },
        });
      }
    });

    // Handle client disconnect
    ws.on('close', () => {
      logger.info('Client disconnected', { clientId });
      this.handleDisconnect(clientId, client);
      this.clients.delete(clientId);
    });

    // Handle errors
    ws.on('error', (error) => {
      logger.error('WebSocket error', { error, clientId });
    });

    // Send ready signal
    this.sendToClient(ws, {
      type: 'connected',
      payload: { clientId, message: 'Connected to streaming server' },
    });
  }

  /**
   * Route incoming messages to handlers
   */
  private handleMessage(clientId: string, client: ConnectedClient, message: ClientMessage): void {
    switch (message.type) {
      case 'auth':
        this.handleAuth(clientId, client, message.payload);
        break;

      case 'init_avatar':
        this.handleInitAvatar(clientId, client, message.payload);
        break;

      case 'avatar_ready':
        this.handleAvatarReady(clientId, client, message.payload);
        break;

      case 'stream_message':
        this.handleStreamMessage(clientId, client, message.payload);
        break;

      case 'interrupt':
        this.handleInterrupt(clientId, client, message.payload);
        break;

      case 'ping':
        this.sendToClient(client.ws, { type: 'pong' });
        break;

      default:
        logger.warn('Unknown message type', { type: message.type, clientId });
    }
  }

  /**
   * Handle authentication and user session setup
   */
  private async handleAuth(clientId: string, client: ConnectedClient, payload: any): Promise<void> {
    try {
      const { userId, conversationId, lemonSliceConfig } = payload;

      if (!userId || !conversationId) {
        this.sendToClient(client.ws, {
          type: 'error',
          payload: { message: 'Missing userId or conversationId' },
        });
        return;
      }

      client.userId = userId;
      client.conversationId = conversationId;

      logger.info('User authenticated', { clientId, userId, conversationId });

      this.sendToClient(client.ws, {
        type: 'auth_success',
        payload: { userId, conversationId },
      });
    } catch (error) {
      logger.error('Authentication failed', { error, clientId });
      this.sendToClient(client.ws, {
        type: 'error',
        payload: { message: 'Authentication failed' },
      });
    }
  }

  /**
   * Initialize LemonSlice avatar session and exchange WebRTC SDP
   */
  private async handleInitAvatar(clientId: string, client: ConnectedClient, payload: any): Promise<void> {
    try {
      const { lemonSliceConfig } = payload;

      if (!client.userId || !client.conversationId) {
        this.sendToClient(client.ws, {
          type: 'error',
          payload: { message: 'User not authenticated' },
        });
        return;
      }

      // Create LemonSlice session instance
      const sessionConfig = {
        apiKey: lemonSliceConfig.apiKey,
        apiUrl: lemonSliceConfig.apiUrl,
        avatarId: lemonSliceConfig.avatarId,
        userId: client.userId,
        conversationId: client.conversationId,
      };

      const lemonSliceSession = new LemonSliceSessionService(sessionConfig);

      // Initialize session and get SDP offer
      const sdpOffer = await lemonSliceSession.initializeSession();

      client.lemonSliceSession = lemonSliceSession;

      // Attach session to streaming service
      this.streamingChatService.setLemonSliceSession(lemonSliceSession);

      logger.info('LemonSlice session initialized', {
        clientId,
        userId: client.userId,
        sessionId: lemonSliceSession.getSession().sessionId,
      });

      // Send SDP offer to client for WebRTC connection
      this.sendToClient(client.ws, {
        type: 'avatar_offer',
        payload: {
          sdp: sdpOffer.sdp,
          type: sdpOffer.type,
        },
      });
    } catch (error) {
      logger.error('Failed to initialize avatar', { error, clientId });
      this.sendToClient(client.ws, {
        type: 'error',
        payload: { message: 'Failed to initialize avatar session' },
      });
    }
  }

  /**
   * Complete WebRTC handshake with SDP answer from client
   */
  private async handleAvatarReady(clientId: string, client: ConnectedClient, payload: any): Promise<void> {
    try {
      const { sdpAnswer } = payload;

      if (!client.lemonSliceSession) {
        this.sendToClient(client.ws, {
          type: 'error',
          payload: { message: 'Avatar session not initialized' },
        });
        return;
      }

      // Complete WebRTC handshake
      await client.lemonSliceSession.completeHandshake(sdpAnswer);

      logger.info('Avatar ready for streaming', { clientId, userId: client.userId });

      this.sendToClient(client.ws, {
        type: 'avatar_ready',
        payload: { message: 'Avatar ready for interaction' },
      });
    } catch (error) {
      logger.error('Avatar handshake failed', { error, clientId });
      this.sendToClient(client.ws, {
        type: 'error',
        payload: { message: 'Avatar handshake failed' },
      });
    }
  }

  /**
   * Handle user message → stream response to avatar
   */
  private async handleStreamMessage(clientId: string, client: ConnectedClient, payload: any): Promise<void> {
    try {
      const { userMessage } = payload;

      if (!client.userId || !client.conversationId || !client.lemonSliceSession) {
        this.sendToClient(client.ws, {
          type: 'error',
          payload: { message: 'Session not ready' },
        });
        return;
      }

      const messageId = `msg_${Date.now()}`;
      client.messageId = messageId;

      logger.info('Starting stream', { clientId, messageId, userId: client.userId });

      // Stream response through LemonSlice avatar
      for await (const message of this.streamingChatService.streamChatWithContext(
        client.userId,
        userMessage,
        client.conversationId
      )) {
        // Send streaming message to client
        this.sendToClient(client.ws, message);

        // Check if client disconnected
        if (client.ws.readyState === WebSocket.CLOSED) {
          logger.info('Client disconnected during stream', { clientId });
          break;
        }
      }

      logger.info('Stream completed', { clientId, messageId });
    } catch (error) {
      logger.error('Streaming error', { error, clientId });
      this.sendToClient(client.ws, {
        type: 'error',
        payload: { message: error instanceof Error ? error.message : 'Streaming failed' },
      });
    }
  }

  /**
   * Handle interrupt request
   */
  private async handleInterrupt(clientId: string, client: ConnectedClient, payload: any): Promise<void> {
    try {
      const { messageId } = payload;

      if (client.messageId) {
        logger.info('Interrupting stream', { clientId, messageId: client.messageId });
        await this.streamingChatService.interrupt(client.messageId);

        this.sendToClient(client.ws, {
          type: 'stream_interrupted',
          payload: { messageId: client.messageId },
        });
      }
    } catch (error) {
      logger.error('Interrupt failed', { error, clientId });
    }
  }

  /**
   * Handle client disconnect
   */
  private async handleDisconnect(clientId: string, client: ConnectedClient): Promise<void> {
    try {
      // Interrupt any active streams
      if (client.messageId) {
        await this.streamingChatService.interrupt(client.messageId);
      }

      // Close LemonSlice session
      if (client.lemonSliceSession) {
        await client.lemonSliceSession.closeSession();
      }

      logger.info('Client cleanup complete', { clientId, userId: client.userId });
    } catch (error) {
      logger.warn('Error during disconnect cleanup', { error, clientId });
    }
  }

  /**
   * Send message to client
   */
  private sendToClient(ws: WebSocket, message: any): void {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(message));
      } catch (error) {
        logger.error('Failed to send message to client', { error });
      }
    }
  }

  /**
   * Start heartbeat to keep connections alive
   */
  startHeartbeat(interval: number = 30000): NodeJS.Timeout {
    this.heartbeatInterval = setInterval(() => {
      this.clients.forEach((client) => {
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.ping();
        }
      });
    }, interval);

    return this.heartbeatInterval;
  }

  /**
   * Shutdown handler
   */
  async shutdown(): Promise<void> {
    logger.info('Shutting down WebSocket handler');

    // Clear heartbeat
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }

    // Close all client sessions
    for (const [clientId, client] of this.clients) {
      try {
        await this.handleDisconnect(clientId, client);
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.close();
        }
      } catch (error) {
        logger.error('Error closing client session', { error, clientId });
      }
    }

    this.clients.clear();
    logger.info('WebSocket handler shutdown complete');
  }

  /**
   * Get connected clients count
   */
  getClientCount(): number {
    return this.clients.size;
  }
}

