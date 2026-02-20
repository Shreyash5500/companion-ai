/**
 * Real-time Streaming Types
 * Defines the contract for token-by-token LLM streaming with LemonSlice avatar
 */

export type StreamingMessageType =
  | 'connected'
  | 'auth_success'
  | 'avatar_offer'
  | 'avatar_ready'
  | 'stream_start'
  | 'llm_token'
  | 'avatar_state'
  | 'stream_complete'
  | 'stream_interrupted'
  | 'error'
  | 'pong';

export interface StreamingMessage {
  type: StreamingMessageType;
  payload: any;
  timestamp: number;
}

export interface LLMToken {
  token: string;
  index: number;
  finishReason?: string;
}

export interface AvatarState {
  mode: 'idle' | 'thinking' | 'speaking' | 'listening';
  emotion?: 'neutral' | 'happy' | 'sad' | 'focused' | 'excited';
  activity: 'idle' | 'thinking' | 'streaming_response' | 'listening';
  timestamp?: number;
}

export interface SDPMessage {
  sdp: string;
  type: 'offer' | 'answer';
}

export interface StreamingContext {
  userId: string;
  conversationId: string;
  messageId: string;
  startTime: number;
  tokens: number;
  abortController?: AbortController;
}

