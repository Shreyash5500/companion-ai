import { createClient } from 'redis';
import { config } from './env';
import { logger } from './logger';

export const redisClient = createClient({
  url: config.redis.url,
  socket: {
    reconnectStrategy: () => false, // Disable auto-reconnect to prevent spam
  },
});

// Only log errors if explicitly listening (error spam prevention)
let errorLogged = false;
redisClient.on('error', (err) => {
  if (!errorLogged) {
    logger.debug('Redis unavailable - continuing without cache', { err });
    errorLogged = true; // Log only once to avoid spam
  }
});

redisClient.on('connect', () => {
  logger.info('Redis connected');
});

export async function connectRedis() {
  try {
    // Set a timeout for connection attempt
    const connectPromise = redisClient.connect();
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Redis connection timeout')), 5000)
    );
    
    await Promise.race([connectPromise, timeoutPromise]);
    logger.info('Redis connection established');
  } catch (error) {
    // Silently fail - Redis is optional for development
    throw error;
  }
}

// Helper functions
export async function redisSet(key: string, value: unknown, exSeconds?: number) {
  try {
    const serialized = JSON.stringify(value);
    if (exSeconds) {
      await redisClient.setEx(key, exSeconds, serialized);
    } else {
      await redisClient.set(key, serialized);
    }
  } catch (error) {
    logger.error('Redis SET error', { key, error });
  }
}

export async function redisGet<T = unknown>(key: string): Promise<T | null> {
  try {
    const value = await redisClient.get(key);
    return value ? JSON.parse(value) as T : null;
  } catch (error) {
    logger.error('Redis GET error', { key, error });
    return null;
  }
}

export async function redisDel(key: string) {
  try {
    await redisClient.del(key);
  } catch (error) {
    logger.error('Redis DEL error', { key, error });
  }
}

export async function redisFlush() {
  try {
    await redisClient.flushAll();
    logger.info('Redis flushed');
  } catch (error) {
    logger.error('Redis FLUSH error', { error });
  }
}
