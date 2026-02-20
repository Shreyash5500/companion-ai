import React, { useEffect, useRef, useState } from 'react';
import { ImmersiveLayout } from '../layouts/ImmersiveLayout';
import { AvatarCore } from '../components/avatar/AvatarCore';
import { InputBar } from '../components/interaction/InputBar';
import { SuggestionChip } from '../components/ui/SuggestionChip';
import { motion, AnimatePresence } from 'framer-motion';
import { Settings, User, History, Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { StreamingWebSocketClient } from '@/api/streamingWebSocket';
import { LemonSliceWebRTC } from '@/api/lemonSliceWebRTC';

export const MainAI = () => {
  const navigate = useNavigate();
  const [avatarState, setAvatarState] = useState<'idle' | 'listening' | 'thinking' | 'speaking'>('idle');
  const [messages, setMessages] = useState<{role: 'user' | 'ai', text: string}[]>([]);

  // Streaming state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const wsClientRef = useRef<StreamingWebSocketClient | null>(null);
  const webrtcRef = useRef<LemonSliceWebRTC | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [displayText, setDisplayText] = useState('');
  const [isConnecting, setIsConnecting] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Setup WebSocket client and WebRTC on mount
  useEffect(() => {
    let mounted = true;

    const init = async () => {
      const userId = 'user_1';
      const conversationId = `conv_${Date.now()}`;

      const client = new StreamingWebSocketClient({
        url: (import.meta.env.VITE_WS_URL as string) || 'ws://localhost:3000/ws',
        userId,
        conversationId,
        lemonSliceConfig: {
          apiKey: (import.meta.env.VITE_LEMONSLICE_API_KEY as string) || '',
          apiUrl: (import.meta.env.VITE_LEMONSLICE_API_URL as string) || '',
          avatarId: (import.meta.env.VITE_LEMONSLICE_AVATAR_ID as string) || '',
        },
        onStateChange: (msg) => {
          // Generic state handler (also handled via specific callbacks below)
          if (!mounted) return;
          if (msg.type === 'llm_token') {
            setDisplayText((t) => t + (msg.payload?.token || ''));
          } else if (msg.type === 'stream_start') {
            setIsStreaming(true);
            setAvatarState('speaking');
          } else if (msg.type === 'stream_complete') {
            setIsStreaming(false);
            setAvatarState('idle');
          } else if (msg.type === 'stream_interrupted') {
            setIsStreaming(false);
            setAvatarState('idle');
          } else if (msg.type === 'avatar_state') {
            // map avatar_state payload activity -> avatarState
            const activity = msg.payload?.activity;
            if (activity === 'listening') setAvatarState('listening');
            if (activity === 'thinking') setAvatarState('thinking');
            if (activity === 'streaming_response' || activity === 'speaking') setAvatarState('speaking');
          }
        },
        onError: (err) => {
          if (!mounted) return;
          setError(err.message);
        },
      });

      wsClientRef.current = client;

      // Token-level updates
      client.onTokenReceived((token) => {
        if (!mounted) return;
        setDisplayText((t) => t + token);
      });

      client.onStreamComplete(() => {
        if (!mounted) return;
        setIsStreaming(false);
        setAvatarState('idle');
      });

      client.onConnectionEstablished(async () => {
        if (!mounted) return;
        setIsConnecting(false);
        // Initialize avatar session (SDP exchange)
        try {
          const sdpOffer = await client.initializeAvatar();
          if (sdpOffer) {
            // Close previous peer if any
            if (webrtcRef.current) {
              await webrtcRef.current.close();
              webrtcRef.current = null;
            }

            const rtc = new LemonSliceWebRTC({
              videoElement: videoRef.current,
              onConnectionStateChange: (state) => {
                // reflect in UI if needed
                if (state === 'connected') {
                  setIsStreaming(true);
                }
                if (state === 'disconnected' || state === 'closed' || state === 'failed') {
                  setIsStreaming(false);
                }
              },
              onError: (e) => {
                setError(e.message);
              },
            });

            webrtcRef.current = rtc;
            const sdpAnswer = await rtc.handleOffer(sdpOffer);
            client.sendAvatarReady(sdpAnswer);
          }
        } catch (err: any) {
          setError(err?.message || 'Failed to initialize avatar session');
        }
      });

      client.onConnectionLost(() => {
        if (!mounted) return;
        setIsConnecting(true);
        setIsStreaming(false);
      });

      // Connect
      try {
        await client.connect();
      } catch (err: any) {
        setError(err?.message || 'WebSocket connection failed');
      }
    };

    init();

    return () => {
      mounted = false;
      (async () => {
        try {
          if (wsClientRef.current) {
            wsClientRef.current.disconnect();
            wsClientRef.current = null;
          }
          if (webrtcRef.current) {
            await webrtcRef.current.close();
            webrtcRef.current = null;
          }
        } catch (e) {
          // swallow
        }
      })();
    };
  }, []);

  const handleSend = async (text: string) => {
    if (!wsClientRef.current) return;
    setMessages(prev => [...prev, { role: 'user', text }]);
    setAvatarState('thinking');
    setDisplayText('');
    setError(null);

    try {
      await wsClientRef.current.streamMessage(text);
    } catch (err: any) {
      setError(err?.message || 'Streaming failed');
      setAvatarState('idle');
    }
  };

  const suggestions = [
    "Analyze my schedule",
    "Draft a new project proposal",
    "Switch to focus mode",
    "Show me the latest metrics"
  ];

  return (
    <ImmersiveLayout>
      <main className="flex flex-col items-center justify-center w-full max-w-4xl gap-12 relative h-full">
        
        {/* Top Navigation (Minimal) */}
        <div className="absolute top-0 w-full flex justify-between items-center px-4 py-2 z-50">
           <button onClick={() => navigate('/profile')} className="p-2 text-white/50 hover:text-white transition-colors">
             <User size={24} />
           </button>
           <div className="flex gap-4">
             <button onClick={() => navigate('/memory')} className="p-2 text-white/50 hover:text-white transition-colors">
               <History size={24} />
             </button>
             <button onClick={() => navigate('/settings')} className="p-2 text-white/50 hover:text-white transition-colors">
               <Settings size={24} />
             </button>
           </div>
        </div>

        {/* Avatar Section */}
        <motion.div 
          layout
          className="flex-1 flex items-center justify-center min-h-[40vh]"
        >
          <AvatarCore state={avatarState} videoRef={videoRef} isStreaming={isStreaming} />
        </motion.div>

        {/* Interaction Layer */}
        <div className="w-full flex flex-col items-center gap-8 pb-10">

          {/* Streaming Output */}
          <div className="w-full max-w-3xl px-4">
            <div className="min-h-[4rem] text-white text-base leading-relaxed break-words p-4 bg-black/30 rounded">
              {displayText || (isConnecting ? 'Initializing avatar...' : 'Say something to begin')}
            </div>
          </div>
          
          {/* Suggestion Chips */}
          <AnimatePresence>
            {avatarState === 'idle' && (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="flex flex-wrap justify-center gap-3"
              >
                {suggestions.map((label, index) => (
                  <SuggestionChip 
                    key={label} 
                    label={label} 
                    delay={index * 0.1}
                    onClick={() => handleSend(label)}
                  />
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Input Area */}
          <div className="w-full px-4">
            <InputBar 
              onSend={handleSend} 
              isListening={avatarState === 'listening'}
            />
            {error && <div className="text-red-400 mt-2 text-sm">{error}</div>}
          </div>
          
          {/* Status Text */}
          <motion.p 
            animate={{ opacity: [0.5, 0.8, 0.5] }}
            transition={{ duration: 3, repeat: Infinity }}
            className="text-white/30 text-xs uppercase tracking-[0.2em] font-light"
          >
            {isConnecting ? 'Initializing avatar...' :
             avatarState === 'idle' ? 'System Online' : 
             avatarState === 'thinking' ? 'Processing...' : 
             avatarState === 'speaking' ? 'Responding...' : 'Listening...'}
          </motion.p>
        </div>

      </main>
    </ImmersiveLayout>
  );
};

// --- Lifecycle: create WS client and WebRTC, handle events ---
export default MainAI;

// Initialize connection once (module-level hook style is handled in component mount)
// Use an additional effect to manage WS + WebRTC lifecycle
// Note: We add the effect below to avoid too much inline logic in render.
(
  () => {
    // noop placeholder so linter doesn't complain about default export vs named
  }
)();

