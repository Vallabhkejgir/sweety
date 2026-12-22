import { Router } from 'express';
import { env } from '../../config/env.js';
import { authRateLimiter } from '../../middleware/rateLimit.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { loginSchema, registerSchema } from './auth.schema.js';
import { authenticateUser, getCurrentUser, registerUser } from './auth.service.js';

export const authRouter = Router();

function clearSessionCookie(res) {
  res.clearCookie('sweety.sid', {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd && Boolean(env.COOKIE_SECURE),
  });
}

function establishSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((regenErr) => {
      if (regenErr) return reject(regenErr);
      req.session.userId = userId;
      req.session.save((saveErr) => {
        if (saveErr) return reject(saveErr);
        return resolve();
      });
    });
  });
}

authRouter.post('/register', authRateLimiter, async (req, res) => {
  const payload = registerSchema.parse(req.body);
  const user = await registerUser(payload);
  await establishSession(req, user.id);
  return res.status(201).json({ user });
});

authRouter.post('/login', authRateLimiter, async (req, res) => {
  const payload = loginSchema.parse(req.body);
  const user = await authenticateUser(payload);
  await establishSession(req, user.id);
  return res.status(200).json({ user });
});

authRouter.post('/logout', (req, res, next) => {
  if (!req.session) {
    clearSessionCookie(res);
    return res.status(204).end();
  }
  req.session.destroy((err) => {
    if (err) return next(err);
    clearSessionCookie(res);
    return res.status(204).end();
  });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await getCurrentUser(req.session.userId);
  return res.status(200).json({ user });
});
