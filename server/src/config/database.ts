import pg from 'pg';
import { config } from './env';
import { logger } from './logger';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: config.database.url,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

pool.on('error', (err) => {
  logger.error('Unexpected error on idle client', { err });
});

// Test connection
export async function testDatabaseConnection() {
  try {
    const client = await pool.connect();
    logger.info('Database connection successful');
    client.release();
    return true;
  } catch (err) {
    logger.error('Database connection failed', { err });
    return false;
  }
}

// Execute query
export async function query<T>(text: string, params?: unknown[]): Promise<T[]> {
  const start = Date.now();
  try {
    const result = await pool.query(text, params);
    const duration = Date.now() - start;
    if (duration > 1000) {
      logger.warn(`Slow query detected: ${duration}ms`, { text });
    }
    return result.rows as T[];
  } catch (error) {
    logger.error('Database query error', { text, error });
    throw error;
  }
}

export async function queryOne<T>(text: string, params?: unknown[]): Promise<T | null> {
  const results = await query<T>(text, params);
  return results[0] || null;
}
