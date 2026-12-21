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
        console.warn('Unable to start BullMQ reminder worker:', err?.message || err);
      });
  }
});

function shutdown(signal) {
  console.log(`Received ${signal}; shutting down gracefully...`);
  server.close(async () => {
    await stopReminderWorker();
    await closeRedisClient();
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
