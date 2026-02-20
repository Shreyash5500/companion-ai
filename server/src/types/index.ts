// Auth & User Types
export interface AuthPayload {
  userId: string;
  email: string;
  iat?: number;
  exp?: number;
}

export interface User {
  id: string;
  email: string;
  password_hash: string;
  created_at: Date;
  updated_at: Date;
}

export interface Session {
  id: string;
  userId: string;
  refreshToken: string;
  expiresAt: Date;
  createdAt: Date;
}

// Message & Chat Types
export type MessageRole = 'user' | 'ai';

export interface Message {
  id: string;
  userId: string;
  role: MessageRole;
  content: string;
  createdAt: Date;
}

export interface ChatContext {
  messages: Message[];
  userProfile?: UserProfile;
  memoryContext?: string;
}

// Memory Types
export interface Memory {
  id: string;
  userId: string;
  content: string;
  embedding: number[];
  metadata: Record<string, unknown>;
  createdAt: Date;
}

// Avatar State Types
export type AvatarMode = 'companion' | 'productivity' | 'chat';
export type AvatarEmotion = 'neutral' | 'happy' | 'sad' | 'focused' | 'excited';
export type AvatarActivity = 'idle' | 'thinking' | 'speaking' | 'working';

export interface AvatarState {
  mode: AvatarMode;
  emotion: AvatarEmotion;
  activity: AvatarActivity;
  speaking: boolean;
  progress?: number;
}

// Subscription Types
export type SubscriptionTier = 'free' | 'pro' | 'enterprise';
export type SubscriptionStatus = 'active' | 'inactive' | 'cancelled';

export interface Subscription {
  id: string;
  userId: string;
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

// Usage Metrics
export interface UsageMetrics {
  id: string;
  userId: string;
  tokensUsed: number;
  messagesCount: number;
  date: Date;
}

// User Profile
export interface UserProfile {
  userId: string;
  name: string;
  avatarMode: AvatarMode;
  preferences: {
    notificationsEnabled: boolean;
    privacyLevel: 'public' | 'private';
    language: string;
  };
  stats: {
    totalMessages: number;
    totalInteractions: number;
    focusTime: number;
  };
}

// WebSocket Event Types
export type WSEventType = 
  | 'message'
  | 'avatar:state'
  | 'typing'
  | 'error'
  | 'connection:status';

export interface WSEvent<T = unknown> {
  type: WSEventType;
  payload: T;
  timestamp: number;
}

// API Response Types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
