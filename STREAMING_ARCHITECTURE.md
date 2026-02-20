# Real-Time AI Companion Streaming Architecture

## Overview

This document describes the production-grade real-time streaming pipeline that enables token-by-token LLM responses with synchronized avatar animation, live TTS audio streaming, and interrupt handling - all with <600ms time-to-first-audio latency.

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          FRONTEND (Vite + React)                            │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌─────────────────────┐      ┌──────────────────────┐                     │
│  │  User Input         │      │  Avatar Component    │                     │
│  │  (Text/Voice)       │      │  • Emotion tracking  │                     │
│  │                     │      │  • Animation state   │                     │
│  └──────────┬──────────┘      │  • Lip-sync          │                     │
│             │                 └─────────┬────────────┘                     │
│             │                           │                                  │
│  ┌──────────▼──────────────────────────▼──────────┐                      │
│  │   WebSocket Streaming Client                   │                      │
│  │   • Token-by-token message streaming           │                      │
│  │   • Binary audio chunk handling                │                      │
│  │   • Automatic reconnect with backoff           │                      │
│  │   • Message queuing when disconnected          │                      │
│  └──────────┬─────────────────────────────────────┘                      │
│             │                                                              │
│  ┌──────────▼──────────────────────────────────────┐                     │
│  │   Streaming Audio Player                       │                     │
│  │   • Progressive PCM playback                   │                     │
│  │   • Real-time buffer management               │                     │
│  │   • Volume/speed control                      │                     │
│  │   • Interrupt support                         │                     │
│  └──────────────────────────────────────────────────┘                     │
│                                                                            │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                            WebSocket (ws://)
                            Message Protocol
                                    │
┌─────────────────────────────────────────────────────────────────────────────┐
│                     BACKEND (Node.js + Express)                            │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────┐                    │
│  │  WebSocket Streaming Handler                    │                    │
│  │  • Client connection management                 │                    │
│  │  • Message routing & authentication             │                    │
│  │  • Heartbeat keepalive (ping/pong)             │                    │
│  │  • Graceful shutdown coordination              │                    │
│  └──────────┬───────────────────────────────────────┘                   │
│             │                                                            │
│  ┌──────────▼──────────────────────────────────────┐                  │
│  │  Streaming Chat Service                        │                  │
│  │  • Orchestrates entire pipeline                │                  │
│  │  • Stream cancellation (AbortController)       │                  │
│  │  • Avatar state emission                       │                  │
│  │  • Memory integration                          │                  │
│  └──────┬───────────────────────────────────────────┘                 │
│         │                                                              │
│    ┌────┴─────────┬─────────────┬────────────────┐                    │
│    │              │             │                │                    │
│  ┌─▼───┐       ┌──▼──┐      ┌──▼──┐        ┌───▼────┐               │
│  │ LLM │       │ TTS │      │Mem  │        │Avatar  │               │
│  │Srv  │       │Srv  │      │Srv  │        │State   │               │
│  │     │       │     │      │     │        │Engine  │               │
│  └──┬──┘       └──┬──┘      └──┬──┘        └───┬────┘               │
│     │             │            │                │                    │
│   OpenAI        LemonSlice   Redis/PG         State                  │
│  Streaming      Streaming    Queries          Mgmt                   │
│                                                                      │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Data Flow: Real-Time Message Streaming

### Phase 1: User Input Reception

```
User sends message → WebSocket Handler → Streaming Chat Service
                      ↓
                   Memory Service
                   (fetch context)
                      ↓
                   LLMService.streamChat()
                   (with AbortController)
```

### Phase 2: Token-by-Token LLM Response

```
OpenAI API (stream: true)
    ↓
LLMService yields tokens
    ↓
StreamingChatService processes each token
    ↓
WebSocket → Frontend (type: 'llm_token')
    │
    └─→ (Every 5 tokens) Update avatar emotion
        Avatar State → WebSocket → Frontend (type: 'avatar_state')
```

### Phase 3: Concurrent TTS Streaming

```
LLMService completed response
    ↓
TTS triggered (text = full response)
    ↓
LemonSlice API (stream: true)
    ↓
AudioChunks streamed
    ↓
WebSocket → Frontend (type: 'tts_chunk')
    ↓
Frontend Audio Player
    ↓
Avatar speaking state → (type: 'avatar_state')
```

### Phase 4: Completion & Persistence

```
TTS stream ends
    ↓
Set avatar.activity = 'idle'
    ↓
Save to Memory Service
    ↓
Clear active stream record
    ↓
Emit complete (type: 'complete')
```

## Key Components

### 1. **WebSocket Streaming Handler** (`server/src/websocket/streamingHandler.ts`)

- **Responsibility**: Real-time bidirectional communication
- **Features**:
  - Client lifecycle management (connect → auth → message → disconnect)
  - Heartbeat/keepalive (ping/pong every 30s)
  - Message routing based on type
  - Graceful shutdown with client notification
  - Connection count tracking
- **Message Types**:
  - `auth`: Authenticate client with userId + conversationId
  - `stream_message`: Send user message for streaming response
  - `interrupt`: Cancel active stream
  - `set_mode`: Change avatar mode
  - `ping`: Heartbeat request

### 2. **Streaming Chat Service** (`server/src/services/streamingChatService.ts`)

- **Responsibility**: Orchestrates the complete streaming pipeline
- **Features**:
  - `streamChatWithContext()`: Main async generator function
  - Context assembly from memory
  - Parallel LLM + TTS streaming
  - Avatar state transitions during streaming
  - Interrupt handling via AbortController
  - Memory persistence

- **Flow**:
  ```
  1. Avatar → thinking state
  2. Fetch conversation history
  3. Stream LLM tokens (with emotion updates)
  4. Avatar → speaking state
  5. Stream TTS chunks concurrently
  6. Avatar → idle state
  7. Persist to memory
  8. Emit complete
  ```

### 3. **Avatar State Engine** (`server/src/engines/avatarStateEngine.ts`)

- **Responsibility**: Real-time avatar state management
- **Features**:
  - State transitions: thinking → speaking → idle
  - Emotion inference from response content
  - State history tracking
  - Mode management (companion/productivity/chat)

- **State Definition**:
  ```typescript
  {
    mode: 'companion' | 'productivity' | 'chat',
    emotion: 'neutral' | 'happy' | 'sad' | 'focused' | 'excited',
    activity: 'idle' | 'thinking' | 'speaking' | 'listening',
    lookAt: { x, y, z }  // For gaze direction
  }
  ```

### 4. **LLM Service** (`server/src/services/llmService.ts`)

- **Responsibility**: OpenAI streaming integration
- **Features**:
  - `streamChat()`: Async generator yielding tokens
  - AbortSignal support for cancellation
  - Proper error handling for aborted requests

- **Key Implementation**:
  ```typescript
  async *streamChat(messages, signal?: AbortSignal) {
    for await (const line of response.data) {
      if (signal?.aborted) break;  // Interrupt support
      const content = parseSSE(line);
      yield content;  // Yield token immediately
    }
  }
  ```

### 5. **TTS Service** (`server/src/services/lemonSliceService.ts`)

- **Responsibility**: LemonSlice audio streaming
- **Features**:
  - `streamSpeech()`: Async generator yielding audio chunks
  - AbortSignal support
  - Phoneme extraction for lip-sync

### 6. **Memory Service** (`server/src/services/memoryService.ts`)

- **Responsibility**: Conversation and semantic memory
- **Features**:
  - `getConversationHistory()`: Fetch last N messages with Redis caching
  - `saveMessage()`: Persist messages with fallback to async retry
  - Semantic search with embeddings
  - Graceful degradation if database offline

### 7. **Frontend WebSocket Client** (`src/api/streamingWebSocket.ts`)

- **Responsibility**: Frontend connection management
- **Features**:
  - Auto-reconnect with exponential backoff
  - Message queuing when disconnected
  - Callback-based event handling
  - Heartbeat support

### 8. **Streaming Audio Player** (`src/lib/streamingAudioPlayer.ts`)

- **Responsibility**: Progressive audio playback
- **Features**:
  - Real-time PCM audio buffering
  - Non-blocking playback
  - Chunk-by-chunk processing
  - Interrupt/stop support
  - Buffer management

## Interrupt Handling

### User Interrupts (e.g., new message, stop button)

```
Frontend sends {type: 'interrupt'}
    ↓
WebSocketHandler.handleInterrupt()
    ↓
StreamingChatService.interruptStream(messageId)
    ↓
AbortController.abort() signal sent to:
  - LLMService.streamChat() → Stops yielding tokens
  - LemonSliceService.streamSpeech() → Stops yielding audio
    ↓
Both services catch ERR_CANCELLED gracefully
    ↓
Avatar.activity = 'listening'
    ↓
Return immediately with interrupt status
```

### Error Handling During Streaming

```
Any error in pipeline → Error caught in streamChatWithContext()
    ↓
Emit {type: 'error', payload: {message}}
    ↓
Avatar.activity = 'idle'
    ↓
Clean up AbortController from activeStreams map
```

## Latency Optimization

### Time-to-First-Audio Target: <600ms

1. **LLM Response Time**: ~300-400ms (OpenAI GPT-4)
2. **TTS Synthesis**: ~100-200ms (first chunk)
3. **Network RTT**: ~50-100ms
4. **Buffer/Playback Overhead**: ~50-100ms

**Total**: ~500-800ms (achievable with streaming)

### Optimization Techniques:

- ✅ Stream tokens immediately without waiting for full response
- ✅ Start TTS synthesis after first ~100 tokens (not full response)
- ✅ Use WebSocket (binary frames) instead of HTTP
- ✅ Concurrent LLM + TTS streams
- ✅ Client-side audio buffering and playback
- ✅ Avoid JSON parsing overhead with binary messages
- ✅ Redis caching for conversation history

## Message Format

### Frontend → Backend: JSON over WebSocket

```typescript
interface ClientMessage {
  type: 'auth' | 'stream_message' | 'interrupt' | 'set_mode' | 'ping';
  payload: {
    [key: string]: any;
  };
}

// Example: Stream message
{
  type: 'stream_message',
  payload: {
    content: "Hello, what can you do?"
  }
}
```

### Backend → Frontend: JSON over WebSocket

```typescript
interface ServerMessage {
  type: 'llm_token' | 'avatar_state' | 'tts_chunk' | 'error' | 'complete' | 'pong';
  payload: {
    [key: string]: any;
  };
  timestamp: number;
}

// Example: LLM Token
{
  type: 'llm_token',
  payload: {
    token: ' I",
    index: 24,
    partial: "Hello! I'm an AI companion. I"
  },
  timestamp: 1708345829000
}

// Example: TTS Chunk (binary audio data)
{
  type: 'tts_chunk',
  payload: {
    id: 'msg_1708345800000_abc123_audio_0',
    data: Uint8Array(512),  // Base64 encoded or binary
    index: 0,
    offset: 0
  },
  timestamp: 1708345829050
}

// Example: Avatar State
{
  type: 'avatar_state',
  payload: {
    mode: 'companion',
    emotion: 'focused',
    activity: 'speaking',
    lookAt: { x: 0, y: 0, z: 0 }
  },
  timestamp: 1708345829075
}
```

## Security Considerations

✅ **Implemented**:

- JWT authentication (JWT tokens passed via auth middleware)
- WebSocket authenticated before accepting messages
- Rate limiting on HTTP endpoints
- CORS whitelist
- Helmet security headers
- InputValidation with Zod

🔒 **Required**:

- HTTPS/WSS enforcement in production
- API key management (.env only, never exposed)
- Database credential rotation
- VPC isolation for database/Redis
- Rate limiting on WebSocket messages
- Input sanitization

## Error Recovery

### Database Offline

- ✅ Memory Service falls back to empty history
- ✅ TTS streaming continues
- ✅ Messages queued for async persistence
- ✅ No user-facing interruption

### Redis Offline

- ✅ Database queries used directly
- ✅ No cache layer, slight latency increase
- ✅ Streaming continues unaffected

### Network Dropout (Frontend)

- ✅ Frontend reconnects with exponential backoff
- ✅ Messages queued while disconnected
- ✅ Audio playback buffers remaining chunks
- ✅ Avatar returns to idle state

### API Rate Limiting

- ✅ OpenAI: Retry with exponential backoff
- ✅ LemonSlice: Queue for retry
- ✅ Graceful error message to user

## Performance Metrics

### Monitoring Points

```
GET /health
{
  status: 'ok',
  timestamp: '2024-02-19T...',
  wsConnections: 42,  // Active WebSocket clients
  activeStreams: 8    // Ongoing message streams
}
```

### Key Metrics to Track

- **Latency**:
  - Time-to-first-token
  - Time-to-first-audio
  - Token generation rate (tokens/sec)
- **Throughput**:
  - Messages/sec
  - WebSocket connections/sec
- **Reliability**:
  - Stream success rate (%)
  - Interrupt response time (ms)
  - Reconnect success rate (%)

## Deployment Configuration

### Environment Variables

```env
# Server
NODE_ENV=production
PORT=3000
API_URL=https://api.example.com
FRONTEND_URL=https://app.example.com

# LLM
OPENAI_API_KEY=sk_...
LLM_MODEL=gpt-4-turbo

# TTS
LEMONSLICE_API_KEY=...

# Database
DATABASE_URL=postgresql://...
REDIS_URL=redis://...

# JWT
JWT_SECRET=very-long-random-string-min-32-chars
```

### Docker Compose

```yaml
services:
  backend:
    image: companion-ai-backend:latest
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - DATABASE_URL=postgresql://db:5432/companion_ai
      - REDIS_URL=redis://redis:6379
    depends_on:
      - db
      - redis

  db:
    image: postgres:15
    environment:
      - POSTGRES_DB=companion_ai
      - POSTGRES_PASSWORD=...

  redis:
    image: redis:7-alpine
```

## Next Steps

1. ✅ **WebSocket Infrastructure** - Implemented
2. ✅ **Streaming Pipelines** - Implemented
3. ✅ **Avatar State Engine** - Implemented
4. ✅ **Interrupt Handling** - Implemented
5. ⏳ **Frontend Integration** - Create MainAI page with streaming
6. ⏳ **Audio Playback UI** - Add avatar talking animation
7. ⏳ **Memory Persistence** - Setup pgvector for embeddings
8. ⏳ **Testing** - E2E tests, load testing
9. ⏳ **Monitoring** - Winston + Sentry integration
10. ⏳ **Deployment** - AWS ECS, CloudFront CDN

## References

- OpenAI Streaming: https://platform.openai.com/docs/api-reference/chat/create
- WebSocket API: https://developer.mozilla.org/en-US/docs/Web/API/WebSocket
- AbortController: https://developer.mozilla.org/en-US/docs/Web/API/AbortController
- Web Audio API: https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API
- LemonSlice TTS: https://lemonslice.dev/docs
