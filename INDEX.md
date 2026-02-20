# Companion AI - Documentation Index

Quick navigation to all project documentation and guides.

## 🚀 Getting Started

| Document | Purpose | Time |
|----------|---------|------|
| [QUICKSTART.md](QUICKSTART.md) | 5-minute setup guide with Docker or local development | 5 min |
| [README.md](README.md) | Complete project overview, features, and API reference | 15 min |
| [setup.sh](setup.sh) | Automated setup script | Run once |

## 📚 Understanding the Project

| Document | Purpose | Time |
|----------|---------|------|
| [PROJECT_MANIFEST.md](PROJECT_MANIFEST.md) | Complete file listing and architecture | 20 min |
| [INTEGRATION_GUIDE.md](INTEGRATION_GUIDE.md) | API client usage with code examples | 15 min |
| [Architecture Tours in QUICKSTART.md](QUICKSTART.md#project-tours) | Guided tours through codebase | 30 min |

## 🏗️ Development

| Path | Purpose | Contains |
|------|---------|----------|
| `src/api/` | Frontend API clients | auth.ts, chat.ts, memory.ts, websocket.ts |
| `server/src/services/` | Business logic | LLM, TTS, Memory services |
| `server/src/engines/` | State machines | Avatar state engine |
| `server/migrations/` | Database setup | SQL schema, migration runners |

**Key Files to Read First:**
1. `server/src/index.ts` - Backend entry point
2. `src/App.tsx` - Frontend routing
3. `src/api/auth.ts` - API integration pattern
4. `server/src/services/llmService.ts` - LLM integration

## 🚀 Deployment

| Document | Purpose | When |
|----------|---------|------|
| [AWS_DEPLOYMENT.md](AWS_DEPLOYMENT.md) | Complete AWS setup guide | Before production |
| [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md) | 100+ item pre-flight checklist | Before launching |
| [GitHub Actions CI/CD](.github/workflows/deploy.yml) | Automated deployment pipeline | Every push to main |

## 🔧 Common Tasks

### Start Development Environment
```bash
# Option 1: With Docker (recommended)
docker-compose up

# Option 2: Local
bash setup.sh
cd server && npm run dev    # Terminal 1
npm run dev                 # Terminal 2
```

### Deploy to Production
```bash
# 1. Follow AWS_DEPLOYMENT.md
# 2. Set environment variables in AWS Secrets Manager
# 3. Push to GitHub main branch
# 4. GitHub Actions automatically deploys
# 5. Check DEPLOYMENT_CHECKLIST.md for post-deployment
```

### Add New API Endpoint
1. Create route in `server/src/routes/`
2. Create controller in `server/src/controllers/`
3. Create API client in `src/api/`
4. See `INTEGRATION_GUIDE.md` for example

### Integrate New Service
1. Create service in `server/src/services/`
2. Add configuration in `server/src/config/env.ts`
3. Update `.env.example` and `server/.env.example`
4. Use service in controller

## 📖 API Reference

### Authentication
```typescript
import { authAPI } from '@/api/auth';
await authAPI.login(email, password);
await authAPI.register(email, password);
```

### Chat
```typescript
import { chatAPI } from '@/api/chat';
await chatAPI.sendMessage(content);
for await (const chunk of chatAPI.streamMessage(content)) { ... }
```

### Memory
```typescript
import { memoryAPI } from '@/api/memory';
await memoryAPI.createMemory(content);
await memoryAPI.searchMemory(query);
```

### WebSocket
```typescript
import { wsClient } from '@/api/websocket';
await wsClient.connect();
wsClient.on('avatar:state', (state) => { ... });
wsClient.emit('message', payload);
```

See [INTEGRATION_GUIDE.md](INTEGRATION_GUIDE.md) for full examples.

## 🏛️ Architecture

### System Layers
```
┌─────────────────────────────────┐
│   Frontend (React + Vite)       │
│   - Components, Pages, Layouts  │
│   - API Clients                 │
└─────────────┬───────────────────┘
              │ HTTP/WebSocket
┌─────────────▼───────────────────┐
│   Backend (Express + TypeScript)│
│   - Routes, Controllers         │
│   - Services, Engines           │
│   - Middlewares, Configs        │
└─────────────┬───────────────────┘
              │
    ┌─────────┼─────────┐
    │         │         │
┌───▼──┐ ┌───▼───┐ ┌──▼───┐
│  DB  │ │ Cache │ │ LLM  │
│  PG  │ │ Redis │ │ API  │
└──────┘ └───────┘ └──────┘
```

### Data Flow
1. **User Input** → Frontend API Client
2. **Request** → Express Controller
3. **Processing** → Service (LLM, TTS, Memory)
4. **Response** → WebSocket Event
5. **Display** → Frontend Component

## 🔐 Security

Key security features implemented:
- JWT + refresh token authentication
- Password hashing (bcryptjs)
- Rate limiting on endpoints
- CORS configuration
- Input validation (Zod)
- SQL injection protection
- Security headers (Helmet)
- Data encryption (TLS, at-rest)

**Before Production:**
- Change all secret keys
- Enable HTTPS
- Configure WAF
- Enable backup recovery
- Set up monitoring
- Review DEPLOYMENT_CHECKLIST.md

## 🏃 Performance

Target metrics:
- API response: < 200ms (p95)
- WebSocket latency: < 500ms
- Database query: < 100ms (p95)
- Uptime: 99.9%
- Error rate: < 0.1%

## 📊 Database

### Tables
- `users` - User accounts
- `sessions` - Refresh tokens
- `messages` - Chat history
- `memory_embeddings` - Vector memory
- `subscriptions` - Billing info
- `usage_metrics` - Rate limiting
- `user_profiles` - Preferences

### Migrations
Run migrations with:
```bash
npm run db:migrate --prefix server
```

See `server/migrations/001_initial_schema.sql` for full schema.

## 🐳 Docker

### Local Development
```bash
docker-compose up
# All services start automatically
# Frontend: http://localhost
# API: http://localhost:3000/api
```

### Production Deployment
```bash
docker build -f server/Dockerfile -t api .
docker build -f Dockerfile -t web .
# Push to registry and deploy to ECS
```

See [AWS_DEPLOYMENT.md](AWS_DEPLOYMENT.md) for details.

## 🔍 Troubleshooting

### API Connection Failed
```bash
curl http://localhost:3000/health
# Should return 200 OK

# Check logs
docker-compose logs -f api
```

### Database Connection Failed
```bash
psql postgresql://user:pass@localhost:5432/companion_ai
# If fails, check DATABASE_URL env var

# Reset database
docker-compose down -v
docker-compose up
```

### WebSocket Not Connecting
```javascript
// In browser console
fetch('http://localhost:3000/health')
  .then(r => console.log(r.status))
  .catch(e => console.log('Backend not running', e))
```

See **Troubleshooting** sections in individual documents.

## 📝 File Reference

### Configuration Files
- `.env.example` - Frontend environment template
- `server/.env.example` - Backend environment template
- `docker-compose.yml` - Local dev environment
- `nginx.conf` - Reverse proxy config
- `tailwind.config.js` - Styling configuration
- `.github/workflows/deploy.yml` - CI/CD pipeline

### Database Files
- `server/migrations/001_initial_schema.sql` - Main schema
- `server/migrations/run.ts` - Migration runner (TypeScript)
- `server/migrations/run.sh` - Migration runner (Bash)

### Source Code Files
- `server/src/index.ts` - Backend entry point
- `server/src/routes/` - API endpoints
- `server/src/controllers/` - Business logic
- `server/src/services/` - External integrations
- `src/api/` - Frontend API clients
- `src/pages/` - Page components

### Documentation Files
- `README.md` - Main documentation
- `QUICKSTART.md` - Quick setup guide
- `PROJECT_MANIFEST.md` - Complete file listing
- `INTEGRATION_GUIDE.md` - API integration examples
- `AWS_DEPLOYMENT.md` - Production deployment
- `DEPLOYMENT_CHECKLIST.md` - Pre-launch checklist
- `INDEX.md` - This file

## 🎯 Common Workflows

### Local Development Loop
```bash
1. Start services: docker-compose up
2. Make code changes
3. Services auto-reload (HMR)
4. Test in http://localhost or http://localhost:5173
5. View logs: docker-compose logs -f
```

### Add New Feature
```bash
1. Design API endpoint
2. Create route in server/src/routes/
3. Create controller in server/src/controllers/
4. Create service if needed in server/src/services/
5. Create API client in src/api/
6. Use API client in frontend component
7. Test in browser
8. Push to GitHub (auto-deploys)
```

### Deploy Changes
```bash
1. Make and test changes locally
2. Commit and push to main branch
3. GitHub Actions runs tests
4. Docker images built and pushed
5. Auto-deploy to ECS
6. Monitor CloudWatch logs
7. Check monitoring dashboard
```

## 🆘 Getting Help

1. **Quick Start** → [QUICKSTART.md](QUICKSTART.md)
2. **Setup Issues** → Check [QUICKSTART.md#debugging-tips](QUICKSTART.md#debugging-tips)
3. **API Questions** → See [INTEGRATION_GUIDE.md](INTEGRATION_GUIDE.md)
4. **Deployment** → Follow [AWS_DEPLOYMENT.md](AWS_DEPLOYMENT.md)
5. **Production Ready** → Review [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md)

## 📞 Support Channels

- **Code Issues** → GitHub Issues
- **Documentation** → This index
- **Architecture** → [PROJECT_MANIFEST.md](PROJECT_MANIFEST.md)
- **Examples** → [INTEGRATION_GUIDE.md](INTEGRATION_GUIDE.md)

## 📅 Last Updated

- **Date**: February 18, 2026
- **Version**: 1.0.0
- **Status**: Production Ready

---

**Start with [QUICKSTART.md](QUICKSTART.md) for immediate setup**  
**Then explore [PROJECT_MANIFEST.md](PROJECT_MANIFEST.md) to understand structure**  
**Finally review [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md) before launch**
