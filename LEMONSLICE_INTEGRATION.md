# LemonSlice Real-Time Avatar Streaming Integration

## Overview

This document describes the complete implementation of LemonSlice real-time avatar streaming with WebRTC peer connections. The system streams LLM-generated text tokens directly to the LemonSlice avatar engine, which handles all animation, lip-sync, and voice synthesis in real-time.

## Architecture

### System Flow

```
User Input
    ↓
[Frontend WebSocket Client]
    ↓
[Backend WebSocket Server]
    ↓
Extract User Context + Memory
    ↓
[LLM Streaming Service] ← OpenAI GPT-4 Stream
    ↓
Token-by-token output
    ↓
[LemonSlice Session Service] ← Forward tokens → [LemonSlice API]
    ↓
LemonSlice renders avatar animation + generates voice
    ↓
WebRTC Peer Connection
    ↓
[Frontend WebRTC Handler]
    ↓
Video Element shows animated avatar
```

### Why This Architecture

1. **LemonSlice Handles All Animation**: No custom lip-sync or morph targets needed
2. **<600ms Latency**: Token-by-token streaming ensures responsive feel
3. **Production-Grade**: WebRTC for resilient video/audio delivery
4. **Interrupt-Safe**: AbortController allows stopping mid-stream cleanly
5. **Stateful Sessions**: Each user maintains persistent avatar session

## Backend Components

### 1. LemonSliceSessionService (`server/src/services/lemonSliceSessionService.ts`)

**Responsibility**: Manage WebRTC session lifecycle and text streaming to LemonSlice

**Key Methods**:

```typescript
async initializeSession(): Promise<LemonSliceSDPOffer>
// Initiates avatar session, returns SDP offer for WebRTC connection
// Called when user authenticates

async completeHandshake(sdpAnswer: string): Promise<void>
// Completes WebRTC peer connection after client sends SDP answer
// Called after frontend creates RTCPeerConnection

async *streamText(textGenerator, abortSignal?): AsyncGenerator<TextStreamMessage>
// Streams LLM tokens to LemonSlice API in real-time
// Processes chunks incrementally for responsive lip-sync

async interrupt(): Promise<void>
// Stops current stream and signals LemonSlice to return to idle
// Called on user interrupt request

async closeSession(): Promise<void>
// Graceful shutdown of WebRTC and session
// Cleans up resources
```

**API Integration**:

```
POST /sessions/initialize
  → Returns: { sessionId, sessionToken, sdpOffer }

POST /sessions/{sessionId}/answer
  → Exchanges SDP answer for complete peer connection

POST /sessions/{sessionId}/text
  → Streams text chunks to avatar engine

POST /sessions/{sessionId}/interrupt
  → Signals avatar to stop speaking and return to idle

POST /sessions/{sessionId}/close
  → Terminates session and cleans up resources
```

### 2. StreamingChatService (`server/src/services/streamingChatService.ts`)

**Responsibility**: Orchestrate LLM generation → LemonSlice forwarding → response saving

**Key Method**:

```typescript
async *streamChatWithContext(
  userId: string,
  userMessage: string,
  conversationId: string
): AsyncGenerator<StreamingMessage>
```

**Flow**:

1. Check LemonSlice session is active
2. Fetch conversation history from memory
3. Stream LLM response token-by-token
4. Forward tokens to LemonSlice session in real-time
5. Emit streaming messages to WebSocket client
6. Save conversation to memory when complete
7. Return idle state when finished

**Streaming Messages Emitted**:

- `stream_start`: Session started
- `llm_token`: LLM token received (also forwarded to avatar)
- `avatar_state`: Avatar activity state (speaking, idle, etc.)
- `stream_complete`: All tokens sent, avatar finished speaking
- `stream_interrupted`: User interrupted the stream
- `error`: Error during streaming

### 3. WebSocketStreamingHandler (`server/src/websocket/streamingHandler.ts`)

**Responsibility**: Manage WebSocket connections and route messages

**Message Types**:

```typescript
// Client → Server
{
  type: 'auth',
  payload: { userId, conversationId, lemonSliceConfig }
}

{
  type: 'init_avatar',
  payload: { lemonSliceConfig }
}

{
  type: 'avatar_ready',
  payload: { sdpAnswer }
}

{
  type: 'stream_message',
  payload: { userMessage }
}

{
  type: 'interrupt',
  payload: { messageId }
}

// Server → Client
{
  type: 'connected',
  payload: { clientId, message }
}

{
  type: 'auth_success',
  payload: { userId, conversationId }
}

{
  type: 'avatar_offer',
  payload: { sdp, type: 'offer' }
}

{
  type: 'avatar_ready',
  payload: { message }
}

{
  type: 'llm_token',
  payload: { token, index, isFinal }
}

{
  type: 'avatar_state',
  payload: { mode, activity, timestamp }
}

{
  type: 'stream_complete',
  payload: { messageId, totalTokens, duration }
}

{
  type: 'error',
  payload: { message }
}
```

## Frontend Components

### 1. StreamingWebSocketClient (`src/api/streamingWebSocket.ts`)

**Responsibility**: Connect to backend and manage streaming lifecycle

**Initialization**:

```typescript
const wsClient = new StreamingWebSocketClient({
  url: "ws://localhost:3000/ws",
  userId: "user_123",
  conversationId: "conv_123",
  lemonSliceConfig: {
    apiKey: "your_api_key",
    apiUrl: "https://api.lemonslice.ai",
    avatarId: "your_avatar_id",
  },
  onStateChange: (msg) => {
    // Handle streaming messages
    // msg.type: 'llm_token', 'avatar_state', 'stream_complete', etc.
  },
  onError: (error) => {
    // Handle errors
  },
});

await wsClient.connect();
```

**Key Methods**:

```typescript
async connect(): Promise<void>
// Establishes WebSocket connection with auto-reconnect
// Sends authentication on connect
// Retries up to 5 times with exponential backoff

async initializeAvatar(): Promise<string>
// Requests avatar session initialization
// Returns SDP offer from server for WebRTC
// Times out after 10 seconds

sendAvatarReady(sdpAnswer: string): void
// Completes WebRTC handshake with SDP answer

async streamMessage(userMessage: string): Promise<void>
// Sends user message to avatar
// Waits for stream_complete or stream_interrupted
// Times out after 2 minutes

interrupt(): void
// Interrupts active stream
// Avatar returns to idle state

disconnect(): void
// Closes WebSocket connection
```

### 2. LemonSliceWebRTC (`src/api/lemonSliceWebRTC.ts`)

**Responsibility**: Create WebRTC peer connection and receive avatar video

**Initialization**:

```typescript
const webrtc = new LemonSliceWebRTC({
  videoElement: document.querySelector("video"),
  onConnectionStateChange: (state) => {
    console.log("Connection state:", state);
    // States: connected, connecting, failed, disconnected, closed, new
  },
  onError: (error) => {
    console.error("WebRTC error:", error);
  },
});
```

**Key Method**:

```typescript
async handleOffer(offer: string): Promise<string>
// Processes SDP offer from server
// Creates RTCPeerConnection
// Sends back SDP answer
// Automatically handles video stream from LemonSlice
```

## Integration Steps

### Step 1: Backend Start

```bash
cd server
npm install
npm run dev
# Server runs on http://localhost:3000
# WebSocket available at ws://localhost:3000/ws
```

**Requirements**:

- PostgreSQL for memory storage (optional in dev)
- Environment variables: `OPENAI_API_KEY`, `LEMONSLICE_API_KEY`

### Step 2: Frontend Component

```typescript
import { StreamingWebSocketClient } from './api/streamingWebSocket';
import { LemonSliceWebRTC } from './api/lemonSliceWebRTC';

export function AvatarChat() {
  const [wsClient, setWsClient] = useState<StreamingWebSocketClient | null>(null);
  const [webrtc, setWebRTC] = useState<LemonSliceWebRTC | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const initialize = async () => {
      // 1. Create WebSocket client
      const ws = new StreamingWebSocketClient({
        url: `ws://localhost:3000/ws`,
        userId: getCurrentUserId(),
        conversationId: getConversationId(),
        lemonSliceConfig: {
          apiKey: import.meta.env.VITE_LEMONSLICE_API_KEY,
          apiUrl: import.meta.env.VITE_LEMONSLICE_API_URL,
          avatarId: import.meta.env.VITE_LEMONSLICE_AVATAR_ID,
        },
        onStateChange: (msg) => {
          // Handle streaming updates
          handleStreamingUpdate(msg);
        },
      });

      await ws.connect();
      setWsClient(ws);

      // 2. Create WebRTC handler
      const rtc = new LemonSliceWebRTC({
        videoElement: videoRef.current,
        onConnectionStateChange: (state) => {
          console.log('WebRTC state:', state);
        },
      });

      // 3. Initialize avatar session
      const sdpOffer = await ws.initializeAvatar();
      const sdpAnswer = await rtc.handleOffer(sdpOffer);

      // 4. Complete handshake
      ws.sendAvatarReady(sdpAnswer);

      setWebRTC(rtc);
    };

    initialize().catch(console.error);
  }, []);

  const sendMessage = async (text: string) => {
    if (!wsClient) return;
    try {
      await wsClient.streamMessage(text);
    } catch (error) {
      console.error('Failed to stream:', error);
    }
  };

  const stopStream = () => {
    wsClient?.interrupt();
  };

  return (
    <div>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className="w-full h-full object-cover"
      />
      <input
        onKeyPress={(e) => {
          if (e.key === 'Enter') sendMessage(e.currentTarget.value);
        }}
        placeholder="Talk to the avatar..."
      />
      <button onClick={stopStream}>Stop</button>
    </div>
  );
}
```

### Step 3: Environment Variables

**Frontend** (`.env`):

```
VITE_API_URL=http://localhost:3000/api
VITE_WS_URL=ws://localhost:3000/ws
VITE_LEMONSLICE_API_KEY=your_lemonslice_api_key
VITE_LEMONSLICE_API_URL=https://api.lemonslice.ai
VITE_LEMONSLICE_AVATAR_ID=your_avatar_id
```

**Backend** (`server/.env`):

```
OPENAI_API_KEY=your_openai_key
LEMONSLICE_API_KEY=your_lemonslice_key
NODE_ENV=development
```

## Real-Time Guarantees

### <600ms Avatar Response Time

1. **User sends message** (0ms)
2. **LLM starts streaming** (0-100ms)
3. **First token to LemonSlice** (100-200ms)
4. **Avatar starts animating** (200-300ms)
5. **Video reaches frontend** (300-600ms)

### Token-by-Token Processing

- Tokens sent to LemonSlice immediately upon generation
- No buffering or batching (except tiny chunks for HTTP efficiency)
- LemonSlice processes incrementally for responsive animation

### Interrupt Handling

1. User presses stop button
2. `interrupt()` called on wsClient
3. Backend aborts LLM generation with `AbortController`
4. LemonSlice stops speaking and returns to idle
5. WebRTC connection maintained for next interaction

## Memory & Caching

### Conversation History

- Stored in PostgreSQL (if available)
- Cached in Redis for fast retrieval
- Last 10 messages used for context
- Graceful fallback to empty conversation if DB unavailable

### Avatar Session Persistence

- One session per user per conversation
- Session maintained across multiple messages
- Session closed on disconnect or timeout
- Resources cleaned up on server shutdown

## Error Handling

### Database Unavailable

- **Development**: Warning logged, features degrade gracefully
- **Production**: Server fails to start (protects data integrity)
- **Memory**: Conversations cached in memory during session

### Network Issues

- **WebSocket**: Auto-reconnect with exponential backoff
- **WebRTC**: Connection state monitoring, fallback messaging
- **LemonSlice API**: Error messages bubbled to frontend

### Stream Errors

- LLM failures → Error message sent to user
- TTS failures → Avatar stops speaking, returns to idle
- Network interruptions → Graceful cleanup and reconnect

## Performance Considerations

### Latency Optimization

1. **Token Generation**: Streaming from OpenAI as fastest possible
2. **Message Routing**: WebSocket binary frames for efficiency
3. **Avatar Processing**: LemonSlice does all heavy lifting
4. **Video Delivery**: WebRTC provides optimal bitrate adaptation

### Scalability

- WebSocket connection pooling
- Per-user session isolation
- Memory service with Redis caching
- Graceful degradation under load

### Monitoring

- WebSocket connection count
- Active stream count
- Error rates by type
- Response time percentiles

## Testing

### Manual Testing Checklist

- [ ] Frontend connects to WebSocket
- [ ] WebRTC peer connection established
- [ ] Avatar video streams to video element
- [ ] User message sent to backend
- [ ] LLM tokens appear in response
- [ ] Avatar animates in real-time
- [ ] User can interrupt stream
- [ ] Conversation history preserved
- [ ] Reconnect after disconnect works
- [ ] Multiple conversations isolated

### Load Testing

- 100+ concurrent connections
- Token generation rate: 50+ tokens/sec
- WebRTC bitrate: 2-8 Mbps depending on video quality
- Memory per session: ~1-2 MB (cached conversation)

## Troubleshooting

### WebSocket Connection Fails

```
Error: WebSocket connection error
```

**Solution**: Check backend is running on correct port (3000)

### Avatar Video Not Showing

```
WebRTC state: failed
```

**Solution**: Verify LemonSlice API credentials in env config

### Streaming Stops Mid-Response

```
Stream timeout / Streaming failed
```

**Solution**: Check LemonSlice API rate limits, firewall

### Memory Leak in Long Sessions

**Solution**: Implement conversation cleanup after 24 hours of inactivity

## Future Enhancements

1. **Persistent Memory**: pgvector semantic search for long-term learning
2. **Multi-Avatar**: Switch between different avatar personalities
3. **Voice Customization**: Avatar voice tone/accent selection
4. **Analytics**: Track engagement, response quality
5. **Offline Mode**: Cache responses for low-bandwidth scenarios
