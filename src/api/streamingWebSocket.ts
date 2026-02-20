/**
 * Frontend WebSocket Client for LemonSlice Avatar Streaming
 * 
 * Responsibilities:
 * 1. Connect to backend WebSocket server
 * 2. Exchange WebRTC SDP with server for avatar session
 * 3. Send user messages and receive streaming responses
 * 4. Handle interrupts and reconnection
 */

export interface StreamingMessage {
  type: string;
  payload?: any;
  timestamp?: number;
}

export interface WebSocketClientConfig {
  url: string;
  userId: string;
  conversationId: string;
  lemonSliceConfig: {
    apiKey: string;
    apiUrl: string;
    avatarId: string;
  };
  onStateChange?: (state: StreamingMessage) => void;
  onError?: (error: Error) => void;
}

type MessageCallback = (message: StreamingMessage) => void;

export class StreamingWebSocketClient {
  private ws: WebSocket | null = null;
  private config: WebSocketClientConfig;
  private isConnected = false;
  private messageHandlers: Map<string, MessageCallback[]> = new Map();
  private messageQueue: StreamingMessage[] = [];
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000; // Start with 1 second
  private activeMessageId: string | null = null;

  constructor(config: WebSocketClientConfig) {
    this.config = config;
  }

  /**
   * Connect to WebSocket server with auto-reconnect
   */
  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(this.config.url);

        this.ws.onopen = () => {
          console.log('WebSocket connected');
          this.isConnected = true;
          this.reconnectAttempts = 0;
          this.reconnectDelay = 1000;

          // Send authentication message
          this.send({
            type: 'auth',
            payload: {
              userId: this.config.userId,
              conversationId: this.config.conversationId,
              lemonSliceConfig: this.config.lemonSliceConfig,
            },
          });

          // Flush message queue
          this.flushMessageQueue();
          resolve();
        };

        this.ws.onmessage = (event) => {
          try {
            const message: StreamingMessage = JSON.parse(event.data);
            this.handleMessage(message);
          } catch (error) {
            console.error('Failed to parse WebSocket message:', error);
          }
        };

        this.ws.onerror = (error) => {
          console.error('WebSocket error:', error);
          const err = new Error('WebSocket connection error');
          this.config.onError?.(err);
          reject(err);
        };

        this.ws.onclose = () => {
          console.log('WebSocket disconnected');
          this.isConnected = false;
          this.attemptReconnect();
        };
      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));
        this.config.onError?.(err);
        reject(err);
      }
    });
  }

  /**
   * Attempt to reconnect with exponential backoff
   */
  private attemptReconnect(): void {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++;
      const delay = Math.min(this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1), 16000);

      console.log(`Attempting reconnect in ${delay}ms (attempt ${this.reconnectAttempts})`);

      setTimeout(() => {
        this.connect().catch((error) => {
          console.error('Reconnect failed:', error);
        });
      }, delay);
    } else {
      const err = new Error('Failed to reconnect after maximum attempts');
      this.config.onError?.(err);
    }
  }

  /**
   * Initialize avatar session and exchange WebRTC SDP
   */
  async initializeAvatar(): Promise<string | null> {
    return new Promise((resolve, reject) => {
      const handler: MessageCallback = (message) => {
        if (message.type === 'avatar_offer') {
          // Server sent SDP offer
          if (message.payload?.sdp) {
            this.off('avatar_offer', handler);
            resolve(message.payload.sdp);
          }
        } else if (message.type === 'error') {
          this.off('avatar_offer', handler);
          reject(new Error(message.payload?.message || 'Avatar initialization failed'));
        }
      };

      this.on('avatar_offer', handler);

      // Send init request
      this.send({
        type: 'init_avatar',
        payload: {
          lemonSliceConfig: this.config.lemonSliceConfig,
        },
      });

      // Timeout after 10 seconds
      setTimeout(() => {
        this.off('avatar_offer', handler);
        reject(new Error('Avatar initialization timeout'));
      }, 10000);
    });
  }

  /**
   * Send avatar ready signal with SDP answer
   */
  sendAvatarReady(sdpAnswer: string): void {
    this.send({
      type: 'avatar_ready',
      payload: { sdpAnswer },
    });
  }

  /**
   * Stream a message to the avatar
   */
  async streamMessage(userMessage: string): Promise<void> {
    this.activeMessageId = `msg_${Date.now()}`;

    return new Promise((resolve, reject) => {
      const handler: MessageCallback = (message) => {
        // Forward state changes to caller
        this.config.onStateChange?.(message);

        // Check for completion
        if (message.type === 'stream_complete' || message.type === 'stream_interrupted') {
          this.off('stream_message', handler);
          resolve();
        } else if (message.type === 'error') {
          this.off('stream_message', handler);
          reject(new Error(message.payload?.message || 'Streaming failed'));
        }
      };

      this.on('stream_message', handler);

      // Send message to stream
      this.send({
        type: 'stream_message',
        payload: { userMessage },
      });

      // Timeout after 2 minutes
      setTimeout(() => {
        this.off('stream_message', handler);
        reject(new Error('Stream timeout'));
      }, 120000);
    });
  }

  /**
   * Interrupt active stream
   */
  interrupt(): void {
    if (this.activeMessageId) {
      this.send({
        type: 'interrupt',
        payload: { messageId: this.activeMessageId },
      });
      this.activeMessageId = null;
    }
  }

  /**
   * Send message to server
   */
  send(message: StreamingMessage): void {
    if (this.isConnected && this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(message));
      } catch (error) {
        console.error('Failed to send message:', error);
        this.messageQueue.push(message);
      }
    } else {
      // Queue message for later
      this.messageQueue.push(message);
    }
  }

  /**
   * Flush queued messages
   */
  private flushMessageQueue(): void {
    while (this.messageQueue.length > 0) {
      const message = this.messageQueue.shift();
      if (message) {
        this.send(message);
      }
    }
  }

  /**
   * Handle incoming messages
   */
  private handleMessage(message: StreamingMessage): void {
    // Route to registered handlers
    const handlers = this.messageHandlers.get(message.type) || [];
    handlers.forEach((handler) => handler(message));

    // Broadcast to state change handlers
    this.config.onStateChange?.(message);
  }

  /**
   * Register message handler (supports multiple)
   */
  private on(type: string, callback: MessageCallback): void {
    if (!this.messageHandlers.has(type)) {
      this.messageHandlers.set(type, []);
    }
    const handlers = this.messageHandlers.get(type);
    if (handlers) {
      handlers.push(callback);
    }
  }

  /**
   * Remove message handler
   */
  private off(type: string, callback: MessageCallback): void {
    const handlers = this.messageHandlers.get(type);
    if (handlers) {
      const index = handlers.indexOf(callback);
      if (index > -1) {
        handlers.splice(index, 1);
      }
    }
  }

  /**
   * Disconnect gracefully
   */
  disconnect(): void {
    if (this.ws) {
      this.isConnected = false;
      this.ws.close();
      this.ws = null;
    }
  }

  /**
   * Check if connected
   */
  getIsConnected(): boolean {
    return this.isConnected;
  }
}

        this.conversationId = conversationId;

        this.ws = new WebSocket(this.url);
        this.ws.binaryType = 'arraybuffer';

        this.ws.addEventListener('open', () => {
          console.log('[WS] Connected');
          this.isConnected = true;
          this.reconnectAttempts = 0;

          // Authenticate
          this.send({
            type: 'auth',
            payload: { userId, conversationId },
          });

          // Start heartbeat
          this.startHeartbeat();

          // Emit connected callback
          this.onConnected?.();

          // Process queued messages
          this.processQueue();

          resolve();
        });

        this.ws.addEventListener('message', (event) => {
          this.handleMessage(event);
        });

        this.ws.addEventListener('close', () => {
          console.log('[WS] Disconnected');
          this.isConnected = false;
          this.stopHeartbeat();
          this.onDisconnected?.();

          // Attempt reconnect
          if (this.reconnectAttempts < this.maxReconnectAttempts) {
            this.reconnectAttempts++;
            const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);
            console.log(`[WS] Reconnecting in ${delay}ms...`);
            setTimeout(() => {
              this.connect(userId, conversationId).catch(console.error);
            }, delay);
          }
        });

        this.ws.addEventListener('error', (event) => {
          console.error('[WS] Error:', event);
          this.onError?.('Connection error');
          reject(new Error('WebSocket connection error'));
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * Disconnect from server
   */
  public disconnect(): void {
    this.stopHeartbeat();
    if (this.ws) {
      this.ws.close(1000, 'Client disconnect');
      this.ws = null;
    }
    this.isConnected = false;
  }

  /**
   * Send streaming chat message
   */
  public streamMessage(content: string): void {
    this.send({
      type: 'stream_message',
      payload: { content },
    });
  }

  /**
   * Interrupt current stream
   */
  public interrupt(messageId?: string): void {
    this.send({
      type: 'interrupt',
      payload: { messageId },
    });
  }

  /**
   * Set avatar mode
   */
  public setAvatarMode(mode: 'companion' | 'productivity' | 'chat'): void {
    this.send({
      type: 'set_mode',
      payload: { mode },
    });
  }

  /**
   * Handle incoming WebSocket messages
   */
  private handleMessage(event: MessageEvent): void {
    try {
      const message: StreamingMessage = JSON.parse(event.data);

      switch (message.type) {
        case 'llm_token':
          this.onToken?.(
            message.payload.token,
            message.payload.index
          );
          break;

        case 'avatar_state':
          this.onAvatarState?.(message.payload);
          break;

        case 'tts_chunk':
          const chunk = new Uint8Array(message.payload.data);
          this.onAudioChunk?.(chunk, message.payload.index);
          break;

        case 'complete':
          this.onComplete?.(message.payload);
          break;

        case 'error':
          this.onError?.(message.payload.message);
          break;

        case 'auth_success':
          console.log('[WS] Authenticated');
          break;

        case 'pong':
          // Heartbeat response
          break;

        default:
          console.warn('[WS] Unknown message type:', message.type);
      }
    } catch (error) {
      console.error('[WS] Message handling error:', error);
    }
  }

  /**
   * Send message to server
   */
  private send(message: any): void {
    if (!this.isConnected || !this.ws) {
      this.messageQueue.push(message);
      console.warn('[WS] Not connected, queuing message');
      return;
    }

    try {
      this.ws.send(JSON.stringify(message));
    } catch (error) {
      console.error('[WS] Send error:', error);
      this.messageQueue.push(message);
    }
  }

  /**
   * Process queued messages
   */
  private processQueue(): void {
    while (this.messageQueue.length > 0 && this.isConnected) {
      const message = this.messageQueue.shift();
      if (message) {
        this.send(message);
      }
    }
  }

  /**
   * Start heartbeat to keep connection alive
   */
  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      if (this.isConnected) {
        this.send({ type: 'ping' });
      }
    }, 30000); // 30 seconds
  }

  /**
   * Stop heartbeat
   */
  private stopHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  /**
   * Register callbacks
   */
  public onTokenReceived(callback: (token: string, index: number) => void): void {
    this.onToken = callback;
  }

  public onAvatarStateChange(callback: (state: AvatarState) => void): void {
    this.onAvatarState = callback;
  }

  public onAudioChunkReceived(callback: (chunk: Uint8Array, index: number) => void): void {
    this.onAudioChunk = callback;
  }

  public onErrorMessage(callback: (message: string) => void): void {
    this.onError = callback;
  }

  public onStreamComplete(callback: (message: any) => void): void {
    this.onComplete = callback;
  }

  public onConnectionEstablished(callback: () => void): void {
    this.onConnected = callback;
  }

  public onConnectionLost(callback: () => void): void {
    this.onDisconnected = callback;
  }

  /**
   * Check if connected
   */
  public getIsConnected(): boolean {
    return this.isConnected;
  }
}
