/**
 * LemonSlice Avatar Companion - Integration Guide
 * 
 * This file describes how to integrate the LemonSlice avatar streaming system
 * with your React application.
 */

// 1. IMPORT THE CLIENTS
// =====================
// import { StreamingWebSocketClient } from './api/streamingWebSocket';
// import { LemonSliceWebRTC } from './api/lemonSliceWebRTC';

// 2. INITIALIZE IN YOUR COMPONENT
// ===============================
/*
const [wsClient, setWsClient] = useState<StreamingWebSocketClient | null>(null);
const [webrtc, setWebRTC] = useState<LemonSliceWebRTC | null>(null);
const videoRef = useRef<HTMLVideoElement>(null);

useEffect(() => {
  const initializeSession = async () => {
    try {
      // Initialize WebSocket connection
      const client = new StreamingWebSocketClient({
        url: `${VITE_WS_URL}`,
        userId: currentUser.id,
        conversationId: conversationId,
        lemonSliceConfig: {
          apiKey: import.meta.env.VITE_LEMONSLICE_API_KEY,
          apiUrl: import.meta.env.VITE_LEMONSLICE_API_URL,
          avatarId: import.meta.env.VITE_LEMONSLICE_AVATAR_ID,
        },
        onStateChange: (msg) => {
          console.log('Stream state:', msg.type);
          if (msg.type === 'llm_token') {
            setResponseText(prev => prev + msg.payload.token);
          }
        },
        onError: (error) => {
          console.error('Streaming error:', error);
          setError(error.message);
        },
      });

      await client.connect();
      setWsClient(client);

      // Initialize WebRTC
      const rtc = new LemonSliceWebRTC({
        videoElement: videoRef.current,
        onConnectionStateChange: (state) => {
          console.log('WebRTC state:', state);
        },
        onError: (error) => {
          console.error('WebRTC error:', error);
        },
      });

      setWebRTC(rtc);

      // Initialize avatar session
      const sdpOffer = await client.initializeAvatar();
      if (sdpOffer) {
        const sdpAnswer = await rtc.handleOffer(sdpOffer);
        client.sendAvatarReady(sdpAnswer);
      }

      setIsReady(true);
    } catch (error) {
      console.error('Failed to initialize:', error);
      setError(error instanceof Error ? error.message : 'Unknown error');
    }
  };

  initializeSession();
}, []);
*/

// 3. SENDING MESSAGES
// ===================
/*
const handleSendMessage = async (message: string) => {
  if (!wsClient) return;

  try {
    setIsStreaming(true);
    await wsClient.streamMessage(message);
    setIsStreaming(false);
  } catch (error) {
    console.error('Failed to stream message:', error);
    setIsStreaming(false);
  }
};
*/

// 4. HANDLING INTERRUPTS
// ======================
/*
const handleInterrupt = () => {
  if (wsClient) {
    wsClient.interrupt();
  }
};
*/

// 5. ENVIRONMENT VARIABLES NEEDED
// ===============================
/*
VITE_API_URL=http://localhost:3000/api
VITE_WS_URL=ws://localhost:3000/ws
VITE_LEMONSLICE_API_KEY=your_api_key
VITE_LEMONSLICE_API_URL=https://api.lemonslice.ai
VITE_LEMONSLICE_AVATAR_ID=your_avatar_id
*/

// 6. FULL INTEGRATION EXAMPLE
// ===========================
/*
import React, { useState, useRef, useEffect } from 'react';
import { StreamingWebSocketClient } from './api/streamingWebSocket';
import { LemonSliceWebRTC } from './api/lemonSliceWebRTC';

interface StreamingMessage {
  type: string;
  payload?: any;
}

export function AvatarChat() {
  const [wsClient, setWsClient] = useState<StreamingWebSocketClient | null>(null);
  const [webrtc, setWebRTC] = useState<LemonSliceWebRTC | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [responseText, setResponseText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const initializeSession = async () => {
      try {
        const client = new StreamingWebSocketClient({
          url: `${import.meta.env.VITE_WS_URL}`,
          userId: 'user_123', // Get from auth
          conversationId: 'conv_' + Date.now(),
          lemonSliceConfig: {
            apiKey: import.meta.env.VITE_LEMONSLICE_API_KEY || '',
            apiUrl: import.meta.env.VITE_LEMONSLICE_API_URL || '',
            avatarId: import.meta.env.VITE_LEMONSLICE_AVATAR_ID || '',
          },
          onStateChange: (msg: StreamingMessage) => {
            if (msg.type === 'llm_token') {
              setResponseText(prev => prev + (msg.payload?.token || ''));
            }
          },
          onError: (error) => {
            console.error('Streaming error:', error);
            setError(error.message);
          },
        });

        await client.connect();
        setWsClient(client);

        const rtc = new LemonSliceWebRTC({
          videoElement: videoRef.current,
          onConnectionStateChange: (state) => {
            console.log('WebRTC state:', state);
          },
        });

        setWebRTC(rtc);

        const sdpOffer = await client.initializeAvatar();
        if (sdpOffer) {
          const sdpAnswer = await rtc.handleOffer(sdpOffer);
          client.sendAvatarReady(sdpAnswer);
        }

        setIsReady(true);
      } catch (error) {
        console.error('Failed to initialize:', error);
        setError(error instanceof Error ? error.message : 'Unknown error');
      }
    };

    initializeSession();

    return () => {
      wsClient?.disconnect();
      webrtc?.close();
    };
  }, []);

  const handleSendMessage = async () => {
    if (!wsClient || !inputRef.current) return;

    const message = inputRef.current.value;
    if (!message.trim()) return;

    try {
      setIsStreaming(true);
      setResponseText('');
      await wsClient.streamMessage(message);
      inputRef.current.value = '';
    } catch (error) {
      console.error('Failed to stream:', error);
    } finally {
      setIsStreaming(false);
    }
  };

  const handleInterrupt = () => {
    if (wsClient && isStreaming) {
      wsClient.interrupt();
      setIsStreaming(false);
    }
  };

  return (
    <div className="flex flex-col h-screen">
      {/* Video Stream */}
      <div className="flex-1 bg-black rounded-lg overflow-hidden">
        {isReady ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-white">
            {error ? `Error: ${error}` : 'Initializing avatar...'}
          </div>
        )}
      </div>

      {/* Chat Input */}
      <div className="p-4 bg-white border-t">
        <div className="flex gap-2">
          <input
            ref={inputRef}
            type="text"
            placeholder="Say something to the avatar..."
            className="flex-1 px-4 py-2 border rounded-lg"
            disabled={!isReady || isStreaming}
          />
          {isStreaming ? (
            <button
              onClick={handleInterrupt}
              className="px-6 py-2 bg-red-500 text-white rounded-lg"
            >
              Stop
            </button>
          ) : (
            <button
              onClick={handleSendMessage}
              className="px-6 py-2 bg-blue-500 text-white rounded-lg disabled:opacity-50"
              disabled={!isReady}
            >
              Send
            </button>
          )}
        </div>

        {responseText && (
          <div className="mt-4 p-3 bg-gray-100 rounded-lg">
            <p className="text-sm font-semibold mb-2">Avatar Response:</p>
            <p className="text-gray-800">{responseText}</p>
          </div>
        )}
      </div>
    </div>
  );
}
*/

export const integrationGuide = {
  description: 'LemonSlice Avatar Streaming Integration Guide',
  steps: [
    '1. Import StreamingWebSocketClient and LemonSliceWebRTC',
    '2. Initialize both in your component useEffect',
    '3. Connect to WebSocket and create WebRTC peer connection',
    '4. Exchange SDP offer/answer for video streaming',
    '5. Send messages via wsClient.streamMessage()',
    '6. Handle stream interrupts via wsClient.interrupt()',
    '7. Monitor video element for avatar video stream',
  ],
  requiredEnv: [
    'VITE_WS_URL=ws://localhost:3000/ws',
    'VITE_LEMONSLICE_API_KEY',
    'VITE_LEMONSLICE_API_URL',
    'VITE_LEMONSLICE_AVATAR_ID',
  ],
};
