import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  buildContentSecurityPolicy,
  createApp,
  getSessionCookieOptions,
} from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { seedDatabase } from '../src/database/seed.js';
import { REMINDER_JOB_OPTIONS } from '../src/jobs/dailyReminder.queue.js';
import { errorHandler, sanitizeLogMessage } from '../src/middleware/errorHandler.js';
import { createAuthRateLimiter } from '../src/middleware/rateLimit.js';

const app = createApp();

describe('Security, Environment Hardening & BullMQ Configuration', () => {
  it('sends a strict Content-Security-Policy header compatible with the React SPA', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);

    const csp = res.headers['content-security-policy'];
    expect(csp).toBeDefined();
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");

    const spaRes = await request(app).get('/login');
    if (spaRes.status === 200) {
      expect(spaRes.headers['content-type']).toContain('text/html');
    }

    const httpsProdCsp = buildContentSecurityPolicy({
      isProd: true,
      COOKIE_SECURE: true,
    });
    expect(httpsProdCsp.directives.upgradeInsecureRequests).toEqual([]);
  });

  it('enforces secure session cookies in HTTPS production while keeping local development HTTP compatible', () => {
    expect(
      getSessionCookieOptions({ isProd: true, COOKIE_SECURE: true })
    ).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
    });

    expect(
      getSessionCookieOptions({ isProd: false, COOKIE_SECURE: false })
    ).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
    });
  });

  it('requires explicit production secrets, rejects placeholder defaults, and disables SEED_ON_BOOT in production', () => {
    // Missing DATABASE_URL & SESSION_SECRET in production
    const missingProd = parseEnv({ NODE_ENV: 'production' });
    expect(missingProd.success).toBe(false);
    expect(missingProd.errors.DATABASE_URL).toBeDefined();
    expect(missingProd.errors.SESSION_SECRET).toBeDefined();

    // Short secret (< 32 chars) in production
    const shortSecret = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@db:5432/sweety',
      SESSION_SECRET: 'too-short-secret-1234',
    });
    expect(shortSecret.success).toBe(false);
    expect(shortSecret.errors.SESSION_SECRET[0]).toContain('32 characters');

    // Placeholder secret from .env.example in production
    const placeholderSecret = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@db:5432/sweety',
      SESSION_SECRET: 'replace-with-a-long-random-secret-at-least-32-chars',
    });
    expect(placeholderSecret.success).toBe(false);
    expect(placeholderSecret.errors.SESSION_SECRET[0]).toContain('insecure default');

    // SEED_ON_BOOT=true rejected in production
    const seedInProd = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@db:5432/sweety',
      SESSION_SECRET: 'a9f8e7d6c5b4a39281706f5e4d3c2b1a09f8e7d6',
      SEED_ON_BOOT: 'true',
    });
    expect(seedInProd.success).toBe(false);
    expect(seedInProd.errors.SEED_ON_BOOT).toBeDefined();

    // Valid production config defaults COOKIE_SECURE to true
    const validProd = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@db:5432/sweety',
      SESSION_SECRET: 'a9f8e7d6c5b4a39281706f5e4d3c2b1a09f8e7d6',
    });
    expect(validProd.success).toBe(true);
    expect(validProd.data.COOKIE_SECURE).toBe(true);
    expect(validProd.data.SEED_ON_BOOT).toBe(false);
  });

  it('explicitly refuses to run demo database seeding in production mode', async () => {
    await expect(seedDatabase(null, { nodeEnv: 'production' })).rejects.toThrow(
      /disabled in production/i
    );
  });

  it('enforces rate limiting on authentication endpoints with 429 RATE_LIMITED', async () => {
    const testApp = express();
    testApp.use(express.json());
    const limiter = createAuthRateLimiter({
      windowMs: 60_000,
      max: 2,
      skip: () => false,
    });
    testApp.post('/login', limiter, (_req, res) => res.status(401).json({ ok: false }));

    expect((await request(testApp).post('/login').send({})).status).toBe(401);
    expect((await request(testApp).post('/login').send({})).status).toBe(401);

    const limited = await request(testApp).post('/login').send({});
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
  });

  it('redacts connection credentials from logs and never leaks stack traces or secrets in 500 responses', async () => {
    expect(
      sanitizeLogMessage(
        'Failed connecting to postgresql://sweety:SuperSecret123@db.internal:5432/sweety and redis://:TopSecretRedis@cache:6379'
      )
    ).toBe(
      'Failed connecting to postgresql://sweety:[REDACTED]@db.internal:5432/sweety and redis://:[REDACTED]@cache:6379'
    );

    const errApp = express();
    errApp.get('/boom', () => {
      throw new Error('DB crash postgresql://admin:MySecretPass@localhost:5432/prod');
    });
    errApp.use(errorHandler);

    const res = await request(errApp).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred.',
      },
    });
    expect(JSON.stringify(res.body)).not.toContain('MySecretPass');
    expect(JSON.stringify(res.body)).not.toContain('stack');
  });

  it('configures BullMQ reminder jobs with 3 attempts, exponential backoff, and bounded retention', () => {
    expect(REMINDER_JOB_OPTIONS).toEqual({
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 2000,
      },
      removeOnComplete: {
        count: 100,
        age: 86400,
      },
      removeOnFail: {
        count: 200,
        age: 604800,
      },
    });
  });
});
