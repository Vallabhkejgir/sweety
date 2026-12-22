import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment from repo root .env first, then server/.env if present
const rootEnvPath = path.resolve(__dirname, '../../../.env');
const serverEnvPath = path.resolve(__dirname, '../../.env');

if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
}
if (fs.existsSync(serverEnvPath)) {
  dotenv.config({ path: serverEnvPath, override: true });
}

export const INSECURE_PRODUCTION_SECRETS = new Set([
  'sweety-dev-secret-please-change-in-production',
  'replace-with-a-long-random-secret-at-least-32-chars',
  'sweety-docker-dev-secret-change-in-production-32chars',
  'changeme',
  'secret',
  'password',
]);

const baseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_TIMEZONE: z.string().min(1).default('Asia/Kolkata'),
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  DATABASE_URL: z.string().min(1).default('postgresql://postgres:postgres@localhost:5432/sweety'),
  TEST_DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://postgres:postgres@localhost:5432/sweety_test'),
  SESSION_SECRET: z
    .string()
    .min(16, 'SESSION_SECRET must be at least 16 characters')
    .default('sweety-dev-secret-please-change-in-production'),
  CLIENT_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  SEED_ON_BOOT: z.enum(['true', 'false']).optional(),
  REDIS_URL: z.string().trim().optional().default(''),
  REPORT_CACHE_TTL_SECONDS: z.coerce.number().int().min(10).max(86400).default(300),
  ENABLE_REMINDER_WORKER: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  REMINDER_CRON: z.string().trim().min(1).default('0 20 * * *'),
});

export function parseEnv(rawEnv = process.env) {
  const parsed = baseEnvSchema.safeParse(rawEnv);
  if (!parsed.success) {
    return {
      success: false,
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  const data = parsed.data;
  const isProd = data.NODE_ENV === 'production';
  const isTest = data.NODE_ENV === 'test';
  const prodErrors = {};

  if (isProd) {
    const rawDbUrl = typeof rawEnv.DATABASE_URL === 'string' ? rawEnv.DATABASE_URL.trim() : '';
    if (!rawDbUrl) {
      prodErrors.DATABASE_URL = ['DATABASE_URL must be explicitly set in production.'];
    }

    const rawSecret =
      typeof rawEnv.SESSION_SECRET === 'string' ? rawEnv.SESSION_SECRET.trim() : '';
    if (!rawSecret) {
      prodErrors.SESSION_SECRET = ['SESSION_SECRET must be explicitly set in production.'];
    } else if (rawSecret.length < 32) {
      prodErrors.SESSION_SECRET = [
        'SESSION_SECRET must be at least 32 characters in production.',
      ];
    } else if (INSECURE_PRODUCTION_SECRETS.has(rawSecret)) {
      prodErrors.SESSION_SECRET = [
        'SESSION_SECRET uses a known placeholder or insecure default in production.',
      ];
    }

    if (data.SEED_ON_BOOT === 'true') {
      prodErrors.SEED_ON_BOOT = [
        'Demo seeding (SEED_ON_BOOT=true) must be disabled in production.',
      ];
    }
  }

  if (Object.keys(prodErrors).length > 0) {
    return {
      success: false,
      errors: prodErrors,
    };
  }

  const cookieSecure =
    data.COOKIE_SECURE !== undefined ? data.COOKIE_SECURE === 'true' : isProd;

  return {
    success: true,
    data: {
      ...data,
      COOKIE_SECURE: cookieSecure,
      SEED_ON_BOOT: data.SEED_ON_BOOT === 'true',
      isProd,
      isTest,
      activeDatabaseUrl: isTest ? data.TEST_DATABASE_URL : data.DATABASE_URL,
    },
  };
}

const resolved = parseEnv(process.env);
if (!resolved.success) {
  console.error('Invalid environment configuration:', resolved.errors);
  process.exit(1);
}

export const env = resolved.data;
