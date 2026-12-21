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

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_TIMEZONE: z.string().min(1).default('Asia/Kolkata'),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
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
  SEED_ON_BOOT: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  REDIS_URL: z.string().trim().optional().default(''),
  REPORT_CACHE_TTL_SECONDS: z.coerce.number().int().min(10).max(86400).default(300),
  ENABLE_REMINDER_WORKER: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  REMINDER_CRON: z.string().trim().min(1).default('0 20 * * *'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const data = parsed.data;

export const env = {
  ...data,
  isProd: data.NODE_ENV === 'production',
  isTest: data.NODE_ENV === 'test',
  activeDatabaseUrl: data.NODE_ENV === 'test' ? data.TEST_DATABASE_URL : data.DATABASE_URL,
};
