# Companion AI - Integration Guide

This guide explains how to integrate the API client libraries into your frontend components.

## Installation

All necessary API clients are already set up in `src/api/`. No additional installation needed.

## Usage Examples

### Authentication API

```typescript
import { authAPI } from '@/api/auth';

// Register
const result = await authAPI.register('user@example.com', 'password123', 'John Doe');
localStorage.setItem('accessToken', result.accessToken);
localStorage.setItem('refreshToken', result.refreshToken);

// Login
const loginResult = await authAPI.login('user@example.com', 'password123');
localStorage.setItem('accessToken', loginResult.accessToken);

// Refresh token (automatic in interceptors)
const newTokens = await authAPI.refresh(refreshToken);
```

### Chat API

```typescript
import { chatAPI } from '@/api/chat';

// Send message
const response = await chatAPI.sendMessage('Hello AI');

// Get message history
const messages = await chatAPI.getMessages(50, 0);

// Search memory
const results = await chatAPI.searchMemory('previous conversation about X');

// Stream response
for await (const chunk of chatAPI.streamMessage('Tell me about something')) {
  console.log('Streamed text:', chunk);
}
```

### Memory API

```typescript
import { memoryAPI } from '@/api/memory';

// Get memories
const memories = await memoryAPI.getMemories(20, 0);

// Create memory
const mem = await memoryAPI.createMemory('Important note', { type: 'note' });

// Delete memory
await memoryAPI.deleteMemory(memoryId);

// Search with semantic search
const results = await memoryAPI.searchMemory('find memories about meetings');
```

### Subscription API

```typescript
import { subscriptionAPI } from '@/api/subscription';

// Get current subscription
const subscription = await subscriptionAPI.getSubscription();

// Create checkout session
const session = await subscriptionAPI.createCheckoutSession('pro');
window.location.href = session.checkoutUrl;

// Cancel subscription
await subscriptionAPI.cancelSubscription();

// Get usage metrics
const usage = await subscriptionAPI.getUsage();
console.log(`Tokens used: ${usage.tokensUsed} / ${usage.limit}`);
```

### WebSocket API

```typescript
import { wsClient } from '@/api/websocket';

// Connect
await wsClient.connect();

// Listen for events
wsClient.on('avatar:state', (state) => {
  console.log('Avatar state:', state);
});

wsClient.on('message', (data) => {
  console.log('New message:', data);
});

wsClient.on('connection:status', (status) => {
  console.log('Connection status:', status.status);
});

// Emit events
wsClient.emit('message', {
  content: 'User message',
  messageId: 'msg_123'
});

// Disconnect
wsClient.disconnect();
```

## Integration in Components

### Login Page Example

```typescript
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { authAPI } from '@/api/auth';
import { wsClient } from '@/api/websocket';

export const Login = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const result = await authAPI.login(email, password);
      
      // Store tokens
      localStorage.setItem('accessToken', result.accessToken);
      localStorage.setItem('refreshToken', result.refreshToken);
      
      // Connect WebSocket
      await wsClient.connect();
      
      navigate('/main');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <form onSubmit={handleLogin}>
      {/* Form fields */}
    </form>
  );
};
```

### Chat Component Example

```typescript
import React, { useState, useEffect } from 'react';
import { chatAPI } from '@/api/chat';
import { wsClient } from '@/api/websocket';

export const ChatComponent = () => {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');

  useEffect(() => {
    // Listen for new messages from WebSocket
    wsClient.on('message', (data) => {
      setMessages(prev => [...prev, data]);
    });
  }, []);

  const handleSendMessage = async () => {
    try {
      const response = await chatAPI.sendMessage(input);
      setInput('');
      // Message will appear via WebSocket listener
    } catch (error) {
      console.error('Failed to send message:', error);
    }
  };

  return (
    <div>
      {messages.map(msg => (
        <div key={msg.id}>{msg.content}</div>
      ))}
      <input value={input} onChange={(e) => setInput(e.target.value)} />
      <button onClick={handleSendMessage}>Send</button>
    </div>
  );
};
```

### Profile Component Example

```typescript
import React, { useEffect, useState } from 'react';
import { subscriptionAPI } from '@/api/subscription';
import { memoryAPI } from '@/api/memory';

export const Profile = () => {
  const [subscription, setSubscription] = useState(null);
  const [usage, setUsage] = useState(null);
  const [memories, setMemories] = useState([]);

  useEffect(() => {
    const loadData = async () => {
      const [sub, use, mems] = await Promise.all([
        subscriptionAPI.getSubscription(),
        subscriptionAPI.getUsage(),
        memoryAPI.getMemories(10, 0)
      ]);
      
      setSubscription(sub);
      setUsage(use);
      setMemories(mems.memories);
    };

    loadData();
  }, []);

  const handleUpgrade = async () => {
    const session = await subscriptionAPI.createCheckoutSession('pro');
    window.location.href = session.checkoutUrl;
  };

  return (
    <div>
      <h2>Profile</h2>
      <p>Tier: {subscription?.tier}</p>
      <p>Tokens Used: {usage?.tokensUsed} / {usage?.limit}</p>
      <button onClick={handleUpgrade}>Upgrade to Pro</button>
      
      <h3>Recent Memories</h3>
      {memories.map(mem => (
        <div key={mem.id}>{mem.content}</div>
      ))}
    </div>
  );
};
```

## Error Handling

All API clients include automatic token refresh and error handling:

```typescript
import { authAPI } from '@/api/auth';

try {
  const result = await authAPI.login(email, password);
} catch (error) {
  if (error.response?.status === 401) {
    // Show login required
  } else if (error.response?.status === 429) {
    // Rate limited
  } else {
    // Other errors
  }
}
```

## Environment Variables

Make sure `src/api/` files can access:
- `import.meta.env.VITE_API_URL` - API base URL
- `import.meta.env.VITE_WS_URL` - WebSocket URL

## Troubleshooting

### CORS Errors
- Backend not running or wrong URL in `.env`
- Check `VITE_API_URL` in frontend `.env`

### 401 Unauthorized
- Token expired or invalid
- Check localStorage for accessToken
- Try refreshing the page (token refresh happens automatically)

### WebSocket Connection Failed
- Check `VITE_WS_URL` in frontend `.env`
- Verify backend WebSocket endpoint is running
- Check browser console for connection errors

## Next Steps

1. Use these integrations in your page components
2. Build out the UI/UX with Framer Motion animations
3. Connect avatar state updates from WebSocket to the avatar component
4. Implement streaming responses for real-time chat feedback
