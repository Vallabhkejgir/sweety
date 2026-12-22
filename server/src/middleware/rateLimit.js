import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

export function createAuthRateLimiter(overrides = {}) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.isTest,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many authentication attempts. Please try again shortly.',
      },
    },
    ...overrides,
  });
}

export const authRateLimiter = createAuthRateLimiter();
