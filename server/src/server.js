import { createApp } from './app.js';
import { pool } from './config/db.js';
import { env } from './config/env.js';
import { closeRedisClient, isRedisConfigured } from './config/redis.js';
import { startReminderWorker, stopReminderWorker } from './jobs/dailyReminder.queue.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`Sweety API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);

  if (env.ENABLE_REMINDER_WORKER && isRedisConfigured() && !env.isTest) {
    startReminderWorker()
      .then(() => {
        console.log(
          `BullMQ daily reminder worker active (cron: "${env.REMINDER_CRON}", tz: ${env.APP_TIMEZONE})`
        );
      })
      .catch((err) => {
        console.warn('Unable to start BullMQ reminder worker:', err?.message || 'Startup error');
      });
  }
});

let isShuttingDown = false;

async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`Received ${signal}; shutting down gracefully...`);
  const forceExitTimer = setTimeout(() => {
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  await new Promise((resolve) => {
    server.close(() => resolve());
  });

  await Promise.allSettled([stopReminderWorker(), closeRedisClient()]);
  try {
    await pool.end();
  } catch {
    // Ignore pool shutdown error if already closed
  }
  clearTimeout(forceExitTimer);
  process.exit(0);
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
