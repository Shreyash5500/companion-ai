import { LemonSliceWebRTC } from '@/api/lemonSliceWebRTC';
import { StreamingWebSocketClient } from '@/api/streamingWebSocket';
import React, { useEffect, useRef, useState } from 'react';

/**
 * Complete Working Example: LemonSlice Avatar Chat Component
 * 
 * This component demonstrates:
 * 1. WebSocket connection to backend
 * 2. WebRTC peer connection for video
 * 3. Real-time message streaming
 * 4. Avatar interaction with interrupt
 * 
 * Usage:
 * <AvatarChatExample userId="user_123" conversationId="conv_123" />
 */

interface AvatarChatExampleProps {
  userId: string;
  conversationId: string;
  onError?: (error: Error) => void;
}

export function AvatarChatExample({
  userId,
  conversationId,
  onError,
}: AvatarChatExampleProps) {
  // State management
  const [isReady, setIsReady] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [responseText, setResponseText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<string>('disconnected');

  // Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const wsClientRef = useRef<StreamingWebSocketClient | null>(null);
  const webrtcRef = useRef<LemonSliceWebRTC | null>(null);

  /**
   * Initialize avatar session on component mount
   */
  useEffect(() => {
    const initializeSession = async () => {
      try {
        setConnectionState('connecting');

        // 1. Create WebSocket client
        const wsClient = new StreamingWebSocketClient({
          url: import.meta.env.VITE_WS_URL || 'ws://localhost:3000/ws',
          userId,
          conversationId,
          lemonSliceConfig: {
            apiKey: import.meta.env.VITE_LEMONSLICE_API_KEY || '',
            apiUrl: import.meta.env.VITE_LEMONSLICE_API_URL || 'https://api.lemonslice.ai',
            avatarId: import.meta.env.VITE_LEMONSLICE_AVATAR_ID || '',
          },
          onStateChange: (msg) => {
            // Handle streaming updates
            handleStreamingUpdate(msg);
          },
          onError: (error) => {
            console.error('WebSocket error:', error);
            setError(error.message);
            onError?.(error);
          },
        });

        // Connect to backend
        await wsClient.connect();
        wsClientRef.current = wsClient;
        console.log('WebSocket connected');

        // 2. Create WebRTC handler
        const webrtc = new LemonSliceWebRTC({
          videoElement: videoRef.current,
          onConnectionStateChange: (state) => {
            console.log('WebRTC connection state:', state);
            setConnectionState(state);
            if (state === 'failed') {
              setError('WebRTC connection failed');
            }
          },
          onError: (error) => {
            console.error('WebRTC error:', error);
            setError(error.message);
            onError?.(error);
          },
        });

        webrtcRef.current = webrtc;

        // 3. Initialize avatar session (get SDP offer)
        console.log('Initializing avatar session...');
        const sdpOffer = await wsClient.initializeAvatar();
        if (!sdpOffer) {
          throw new Error('Failed to get SDP offer from server');
        }

        // 4. Create WebRTC peer connection (get SDP answer)
        console.log('Creating WebRTC peer connection...');
        const sdpAnswer = await webrtc.handleOffer(sdpOffer);

        // 5. Send SDP answer back to server
        console.log('Sending SDP answer to server...');
        wsClient.sendAvatarReady(sdpAnswer);

        // Ready for interaction
        setIsReady(true);
        setConnectionState('connected');
        setError(null);
        console.log('Avatar session ready for interaction');
      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));
        console.error('Failed to initialize avatar:', err);
        setError(err.message);
        setConnectionState('failed');
        onError?.(err);
      }
    };

    initializeSession();

    // Cleanup on unmount
    return () => {
      wsClientRef.current?.disconnect();
      webrtcRef.current?.close();
    };
  }, [userId, conversationId, onError]);

  /**
   * Handle streaming updates from server
   */
  const handleStreamingUpdate = (message: any) => {
    console.log('Streaming update:', message.type);

    switch (message.type) {
      case 'llm_token':
        // Accumulate response text
        setResponseText((prev) => prev + (message.payload?.token || ''));
        break;

      case 'avatar_state':
        // Update UI based on avatar state
        console.log('Avatar state:', message.payload);
        break;

      case 'stream_complete':
        // Stream finished
        setIsStreaming(false);
        console.log('Stream complete. Tokens:', message.payload?.totalTokens);
        break;

      case 'stream_interrupted':
        // User interrupted
        setIsStreaming(false);
        console.log('Stream interrupted by user');
        break;

      case 'error':
        // Error during streaming
        setError(message.payload?.message || 'Streaming error');
        setIsStreaming(false);
        break;

      default:
        console.log('Unknown message type:', message.type);
    }
  };

  /**
   * Send message to avatar
   */
  const handleSendMessage = async (text: string) => {
    if (!text.trim() || !wsClientRef.current || isStreaming) {
      return;
    }

    try {
      setIsStreaming(true);
      setResponseText('');
      setError(null);

      console.log('Sending message to avatar:', text);
      await wsClientRef.current.streamMessage(text);

      console.log('Stream completed');
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      console.error('Failed to stream message:', err);
      setError(err.message);
    } finally {
      setIsStreaming(false);
    }
  };

  /**
   * Interrupt current stream
   */
  const handleInterrupt = () => {
    if (wsClientRef.current && isStreaming) {
      console.log('Interrupting stream...');
      wsClientRef.current.interrupt();
      setIsStreaming(false);
    }
  };

  /**
   * Handle input submission
   */
  const handleInputKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !isStreaming && inputRef.current) {
      const text = inputRef.current.value;
      if (text.trim()) {
        handleSendMessage(text);
        inputRef.current.value = '';
      }
    }
  };

  // Render
  return (
    <div className="flex flex-col h-screen bg-white">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-800 text-white p-4">
        <h1 className="text-2xl font-bold">LemonSlice Avatar Chat</h1>
        <p className="text-sm opacity-90">
          Status: {connectionState} {!isReady ? '(Initializing...)' : '(Ready)'}
        </p>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4">
          <p className="font-semibold">Error</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      {/* Video Container */}
      <div className="flex-1 bg-black rounded-lg m-4 overflow-hidden flex items-center justify-center">
        {isReady ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
            onLoadedMetadata={() => console.log('Video metadata loaded')}
            onLoadStart={() => console.log('Video loading...')}
            onError={(e) => console.error('Video error:', e)}
          />
        ) : (
          <div className="text-white text-center">
            <div className="text-6xl mb-4">🎬</div>
            <p className="text-xl font-semibold">Initializing Avatar...</p>
            <p className="text-sm opacity-70 mt-2">
              {connectionState === 'failed' ? 'Failed to initialize' : `Status: ${connectionState}`}
            </p>
          </div>
        )}
      </div>

      {/* Response Display */}
      {responseText && (
        <div className="bg-blue-50 border-t border-blue-200 p-4 max-h-32 overflow-y-auto">
          <p className="text-sm font-semibold text-blue-900 mb-2">Avatar Response:</p>
          <p className="text-gray-700">{responseText}</p>
        </div>
      )}

      {/* Input Area */}
      <div className="bg-white border-t border-gray-200 p-4">
        <div className="flex gap-3">
          <input
            ref={inputRef}
            type="text"
            placeholder={isReady ? 'Say something to the avatar...' : 'Initializing...'}
            className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
            disabled={!isReady || isStreaming}
            onKeyPress={handleInputKeyPress}
          />

          {isStreaming ? (
            <button
              onClick={handleInterrupt}
              className="px-6 py-3 bg-red-500 hover:bg-red-600 text-white font-semibold rounded-lg transition-colors"
              title="Stop the avatar's response"
            >
              Stop
            </button>
          ) : (
            <button
              onClick={() => {
                const text = inputRef.current?.value || '';
                if (text.trim()) {
                  handleSendMessage(text);
                  if (inputRef.current) {
                    inputRef.current.value = '';
                  }
                }
              }}
              className="px-6 py-3 bg-blue-500 hover:bg-blue-600 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={!isReady}
              title="Send message to avatar"
            >
              Send
            </button>
          )}
        </div>

        <div className="mt-3 flex gap-2 text-sm text-gray-600">
          <span className={`px-3 py-1 rounded-full ${connectionState === 'connected' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
            WebRTC: {connectionState}
          </span>
          {isStreaming && (
            <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-700 animate-pulse">
              Streaming...
            </span>
          )}
        </div>
      </div>

      {/* Debug Info (optional) */}
      {process.env.NODE_ENV === 'development' && (
        <div className="bg-gray-100 border-t border-gray-300 p-2 text-xs text-gray-700 max-h-20 overflow-y-auto">
          <details>
            <summary className="cursor-pointer font-semibold">Debug Info</summary>
            <pre className="mt-2 text-gray-600">
{`userId: ${userId}
conversationId: ${conversationId}
connectionState: ${connectionState}
isReady: ${isReady}
isStreaming: ${isStreaming}
responseLength: ${responseText.length}`}
            </pre>
          </details>
        </div>
      )}
    </div>
  );
}

/**
 * Usage Example:
 * 
 * import { AvatarChatExample } from '@/components/examples/AvatarChatExample';
 * 
 * export function Page() {
 *   return (
 *     <AvatarChatExample
 *       userId={currentUser.id}
 *       conversationId={conversationId}
 *       onError={(error) => {
 *         console.error('Avatar error:', error);
 *         // Show error toast, etc.
 *       }}
 *     />
 *   );
 * }
 */
