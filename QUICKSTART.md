# Quick Start Guide - Companion AI

## 5-Minute Setup

### Prerequisites
- Node.js 18+
- Docker (optional, for simpler setup)

### Option 1: With Docker (Recommended)

```bash
# 1. Clone and setup
git clone <repo>
cd Companion-AI-main

# 2. Configure environment
cp server/.env.example server/.env
cp .env.example .env

# Edit .env files and add:
# - OPENAI_API_KEY
# - LEMONSLICE_API_KEY

# 3. Start everything
docker-compose up

# 4. Access the application
# Frontend: http://localhost (or http://localhost:5173 if accessing Vite directly)
# API: http://localhost:3000/api
```

### Option 2: Local Development

```bash
# 1. Clone and setup
git clone <repo>
cd Companion-AI-main
bash setup.sh

# 2. Start PostgreSQL and Redis
# Use existing installations or:
docker-compose up postgres redis

# 3. In Terminal 1: Start Backend
cd server
npm run dev

# 4. In Terminal 2: Start Frontend
npm run dev

# 5. Access at http://localhost:5173
```

## Project Tours

### Tour 1: Understanding the Architecture (10 min)

Open these files in order:

1. **src/App.tsx** - Frontend routing structure
2. **server/src/index.ts** - Backend Express setup
3. **src/api/auth.ts** - How frontend talks to backend
4. **server/src/routes/auth.ts** - Backend route handling
5. **server/src/controllers/authController.ts** - Business logic

### Tour 2: Real-time Chat Flow (15 min)

1. **src/pages/MainAI.tsx** - Main chat interface
2. **src/api/websocket.ts** - WebSocket client setup
3. **server/src/index.ts** - WebSocket server setup (line ~90)
4. **server/src/services/llmService.ts** - LLM integration
5. **server/src/services/lemonSliceService.ts** - Voice synthesis

### Tour 3: Memory & Persistence (10 min)

1. **server/src/services/memoryService.ts** - Memory management
2. **server/migrations/001_initial_schema.sql** - Database schema
3. **src/api/memory.ts** - Frontend memory API
4. **server/src/controllers/memoryController.ts** - Backend memory logic

### Tour 4: Avatar State Management (8 min)

1. **server/src/engines/avatarStateEngine.ts** - Avatar state machine
2. **src/components/avatar/AvatarCore.tsx** - Avatar rendering
3. **src/pages/MainAI.tsx** - Avatar state updates

## Common Tasks

### Add a New API Endpoint

1. **Create route** in `server/src/routes/example.ts`
2. **Create controller** in `server/src/controllers/exampleController.ts`
3. **Create API client** in `src/api/example.ts`
4. **Use in component**: 
```typescript
import { exampleAPI } from '@/api/example';
const result = await exampleAPI.someMethod();
```

### Integrate a New LLM Service

1. **Update** `server/src/services/llmService.ts`
2. **Add new config** in `server/src/config/env.ts`
3. **Update environment variables** in `.env.example`
4. **Test**: Call from `server/src/controllers/chatController.ts`

### Customize Avatar Animations

1. **Edit** `src/components/avatar/AvatarCore.tsx`
2. **Update states** in `server/src/engines/avatarStateEngine.ts`
3. **Test with**: WebSocket events from the backend

### Deploy to Production

See [AWS_DEPLOYMENT.md](AWS_DEPLOYMENT.md)

## Debugging Tips

### Check if backend is running
```bash
curl http://localhost:3000/health
```

### Check database connection
```bash
psql postgresql://user:password@localhost:5432/companion_ai
```

### Check Redis connection
```bash
redis-cli -h localhost -p 6379 ping
# Should return: PONG
```

### View backend logs
```bash
# With Docker
docker-compose logs -f api

# Without Docker (from server directory)
tail -f logs/all.log
```

### Check WebSocket connection
```javascript
// In browser console
const ws = new WebSocket('ws://localhost:3000/ws');
ws.onopen = () => console.log('Connected');
ws.onerror = (e) => console.log('Error:', e);
```

## Useful Commands

```bash
# Frontend
npm run dev          # Start dev server
npm run build        # Build for production
npm run preview      # Preview production build
npm run lint         # Check code quality

# Backend
cd server
npm run dev          # Start dev server
npm run build        # Build TypeScript
npm run db:migrate   # Run database migrations
npm run lint         # Check code quality

# Docker
docker-compose up                    # Start all services
docker-compose down                  # Stop all services
docker-compose logs -f api           # Watch API logs
docker-compose exec api sh           # Shell into API container
docker-compose exec postgres psql -U companion -d companion_ai  # DB shell
```

## Environment Setup Checklist

- [ ] Clone repository
- [ ] Run `bash setup.sh` or manual installation
- [ ] Copy `.env.example` → `.env` and update values
- [ ] Copy `server/.env.example` → `server/.env` and update values
- [ ] Get API keys:
  - [ ] OpenAI - https://platform.openai.com
  - [ ] LemonSlice - https://lemonslice.dev
  - [ ] Stripe (optional) - https://stripe.com
- [ ] Start services:
  - [ ] `docker-compose up` OR
  - [ ] PostgreSQL, Redis, then `npm run dev` in both folders
- [ ] Test access to:
  - [ ] http://localhost:5173 (frontend)
  - [ ] http://localhost:3000/health (backend)
- [ ] Create test account and login

## Next Steps

1. **Understand the codebase** - Follow the tours above
2. **Customize the UI** - Edit components in `src/components/`
3. **Add features** - Extend services and controllers
4. **Deploy** - Follow AWS_DEPLOYMENT.md for production
5. **Monitor** - Set up logging and error tracking

## Getting Help

- 📖 **README.md** - Full project documentation
- 🚀 **AWS_DEPLOYMENT.md** - Production deployment
- ✅ **DEPLOYMENT_CHECKLIST.md** - Pre-production checklist
- 🔗 **INTEGRATION_GUIDE.md** - API integration examples
- 💬 **Issues** - GitHub issues

## Tips & Tricks

**Restart everything quickly:**
```bash
docker-compose down -v && docker-compose up
```

**Reset database:**
```bash
docker-compose exec postgres psql -U companion -d companion_ai -f /dev/stdin < server/migrations/001_initial_schema.sql
```

**Generate new JWT secret:**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Test LLM integration:**
```bash
curl -X POST http://localhost:3000/api/chat/message \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"content":"Hello"}'
```

Happy coding! 🚀
