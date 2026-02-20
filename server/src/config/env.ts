import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const envSchema = z.object({
  // Server
  NODE_ENV: z.enum(['development', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  API_URL: z.string().url(),
  FRONTEND_URL: z.string().url(),

  // Database
  DATABASE_URL: z.string(),

  // Redis
  REDIS_URL: z.string(),

  // JWT
  JWT_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_EXPIRY: z.string().default('15m'),
  JWT_REFRESH_EXPIRY: z.string().default('7d'),

  // Logging
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  SENTRY_DSN: z.string().optional(),

  // LemonSlice
  LEMONSLICE_API_KEY: z.string(),
  LEMONSLICE_API_URL: z.string().url(),

  // LLM
  OPENAI_API_KEY: z.string(),
  LLM_MODEL: z.string().default('gpt-4-turbo'),

  // Email
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),

  // Stripe
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_PUBLISHABLE_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),

  // Features
  ENABLE_MEMORY_PERSISTENCE: z.string().default('true'),
  ENABLE_REALTIME_STREAMING: z.string().default('true'),
  ENABLE_AVATAR_ANIMATION: z.string().default('true'),
});

export const env = envSchema.parse(process.env);

export const config = {
  server: {
    nodeEnv: env.NODE_ENV,
    port: env.PORT,
    apiUrl: env.API_URL,
    frontendUrl: env.FRONTEND_URL,
  },
  database: {
    url: env.DATABASE_URL,
  },
  redis: {
    url: env.REDIS_URL,
  },
  jwt: {
    secret: env.JWT_SECRET,
    refreshSecret: env.JWT_REFRESH_SECRET,
    expiry: env.JWT_EXPIRY,
    refreshExpiry: env.JWT_REFRESH_EXPIRY,
  },
  logging: {
    level: env.LOG_LEVEL,
    sentryDsn: env.SENTRY_DSN,
  },
  lemonslice: {
    apiKey: env.LEMONSLICE_API_KEY,
    apiUrl: env.LEMONSLICE_API_URL,
  },
  llm: {
    openaiKey: env.OPENAI_API_KEY,
    model: env.LLM_MODEL,
  },
  email: {
    smtpHost: env.SMTP_HOST,
    smtpPort: env.SMTP_PORT,
    smtpUser: env.SMTP_USER,
    smtpPass: env.SMTP_PASS,
  },
  stripe: {
    secretKey: env.STRIPE_SECRET_KEY,
    publishableKey: env.STRIPE_PUBLISHABLE_KEY,
    webhookSecret: env.STRIPE_WEBHOOK_SECRET,
  },
  features: {
    memoryPersistence: env.ENABLE_MEMORY_PERSISTENCE === 'true',
    realtimeStreaming: env.ENABLE_REALTIME_STREAMING === 'true',
    avatarAnimation: env.ENABLE_AVATAR_ANIMATION === 'true',
  },
};
