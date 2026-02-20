import cors from 'cors';
import express, { Express, NextFunction, Request, Response } from 'express';
import 'express-async-errors';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';

import { testDatabaseConnection } from './config/database';
import { config } from './config/env';
import { logger } from './config/logger';
import { connectRedis } from './config/redis';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler';

// Routes
import authRoutes from './routes/auth';
import chatRoutes from './routes/chat';
import memoryRoutes from './routes/memory';
import profileRoutes from './routes/profile';
import subscriptionRoutes from './routes/subscription';

// Services
import { LLMService } from './services/llmService';
import { MemoryService } from './services/memoryService';
import { StreamingChatService } from './services/streamingChatService';
import { WebSocketStreamingHandler } from './websocket/streamingHandler';

// Create server
const app: Express = express();
const server = createServer(app);

// Initialize WebSocket
const wss = new WebSocketServer({ server, path: '/ws' });
logger.info('WebSocket server initialized');

// Trust proxy
app.set('trust proxy', 1);

// Security Middleware
app.use(helmet());
app.use(
  cors({
    origin: config.server.frontendUrl,
    credentials: true,
    optionsSuccessStatus: 200,
  })
);

// Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
});

const chatLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10, // limit to 10 chat messages per minute
  keyGenerator: (req) => (req.user as any)?.userId || req.ip,
});

app.use('/api/', limiter);
app.use('/api/chat/', chatLimiter);

// Body Parser Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Request Logging Middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info('HTTP Request', {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
    });
  });
  next();
});

// Initialize services and engines
let streamingChatService: StreamingChatService;
let wsHandler: WebSocketStreamingHandler;

// Health Check
app.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    wsConnections: wsHandler?.getConnectionCount() || 0,
    activeStreams: streamingChatService?.getActiveStreamCount() || 0,
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/memory', memoryRoutes);
app.use('/api/subscription', subscriptionRoutes);

// WebSocket Connection Handler with Streaming Support
wss.on('connection', (ws, req) => {
  logger.info('WebSocket client connected', { remoteAddress: req.socket.remoteAddress });
  wsHandler.onConnection(ws as any);
});

// 404 Handler
app.use(notFoundHandler);

// Error Handler (must be last)
app.use(errorHandler);

// Graceful Shutdown
let heartbeatInterval: NodeJS.Timer | null = null;

process.on('SIGINT', async () => {
  logger.info('Shutting down gracefully...');
  
  // Stop heartbeat
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
  }
  
  // Close WebSocket connections
  wsHandler?.shutdown();
  
  // Interrupt all active streams
  streamingChatService?.interruptAllStreams();
  
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });

  // Force exit after 10 seconds
  setTimeout(() => {
    logger.warn('Forcing shutdown after timeout');
    process.exit(1);
  }, 10000);
});

// Start Server
async function startServer() {
  try {
    // Test database connection (non-blocking in development)
    const dbConnected = await testDatabaseConnection();
    if (!dbConnected) {
      logger.warn('Database connection failed - running in limited mode');
      if (config.server.nodeEnv === 'production') {
        throw new Error('Database connection failed');
      }
    }

    // Connect to Redis (optional)
    try {
      await connectRedis();
    } catch (error) {
      logger.warn('Redis connection failed - memory caching disabled', { error });
    }

    // Initialize services
    const llmService = new LLMService();
    const memoryService = new MemoryService();

    streamingChatService = new StreamingChatService(
      llmService,
      memoryService
    );

    wsHandler = new WebSocketStreamingHandler(streamingChatService);

    // Start heartbeat for WebSocket connections
    heartbeatInterval = wsHandler.startHeartbeat(30000);

    // Start listening
    server.listen(config.server.port, () => {
      logger.info(`Server running on port ${config.server.port}`);
      logger.info(`Environment: ${config.server.nodeEnv}`);
      logger.info('Ready for real-time streaming connections');
    });
  } catch (error) {
    logger.error('Failed to start server', { error });
    process.exit(1);
  }
}

startServer();

export { app, server, streamingChatService, wsHandler, wss };

