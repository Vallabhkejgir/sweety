import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import connectPgSimple from 'connect-pg-simple';
import cors from 'cors';
import express from 'express';
import session from 'express-session';
import helmet from 'helmet';
import { pool, query } from './config/db.js';
import { env } from './config/env.js';
import { checkRedisHealth } from './config/redis.js';
import { errorHandler } from './middleware/errorHandler.js';
import { originCheck } from './middleware/originCheck.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { doctorRouter } from './modules/doctor/doctor.routes.js';
import { readingsRouter } from './modules/readings/readings.routes.js';
import { remindersRouter } from './modules/reminders/reminders.routes.js';
import { reportsRouter } from './modules/reports/reports.routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PgSession = connectPgSimple(session);

export function buildContentSecurityPolicy(currentEnv = env) {
  return {
    useDefaults: true,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      fontSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      upgradeInsecureRequests:
        currentEnv.isProd && Boolean(currentEnv.COOKIE_SECURE) ? [] : null,
    },
  };
}

export function getSessionCookieOptions(currentEnv = env) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: currentEnv.isProd && Boolean(currentEnv.COOKIE_SECURE),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

export function createApp() {
  const app = express();

  if (env.isProd) {
    app.set('trust proxy', 1);
  }

  app.use(
    helmet({
      contentSecurityPolicy: buildContentSecurityPolicy(env),
    })
  );

  if (!env.isProd) {
    app.use(
      cors({
        origin: env.CLIENT_ORIGIN,
        credentials: true,
      })
    );
  }

  app.use(express.json({ limit: '64kb' }));

  app.use(
    session({
      name: 'sweety.sid',
      store: new PgSession({
        pool,
        tableName: 'session',
        pruneSessionInterval: env.isTest ? false : 60 * 15,
      }),
      secret: env.SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      cookie: getSessionCookieOptions(env),
    })
  );

  app.use(originCheck);

  app.get('/api/health', async (_req, res) => {
    await query('SELECT 1');
    const redis = await checkRedisHealth();
    return res.status(200).json({ status: 'ok', db: 'connected', redis });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/readings', readingsRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/reminders', remindersRouter);
  app.use('/api/doctor', doctorRouter);

  app.use('/api', (_req, res) => {
    return res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'API endpoint not found.',
      },
    });
  });

  // Serve built React frontend on same origin in production/Docker
  const clientDistDir = path.resolve(__dirname, '../../client/dist');
  const indexHtmlPath = path.join(clientDistDir, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    app.use(express.static(clientDistDir));
    app.get('/{*splat}', (_req, res, next) => {
      res.sendFile('index.html', { root: clientDistDir }, (err) => {
        if (err) next(err);
      });
    });
  }

  app.use(errorHandler);

  return app;
}
