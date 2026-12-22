import { Queue, Worker } from 'bullmq';
import { env } from '../config/env.js';
import { createBullMqConnection, isRedisConfigured } from '../config/redis.js';
import { getTodayInTimezone } from '../utils/date.js';
import { runDailyReminderCheck } from './dailyReminder.service.js';

export const REMINDER_QUEUE_NAME = 'sweety-daily-reminders';
export const REMINDER_JOB_NAME = 'daily-reminder-check';
export const REMINDER_SCHEDULER_ID = 'daily-glucose-reminder';

export const REMINDER_JOB_OPTIONS = {
  attempts: 3,
  backoff: {
    type: 'exponential',
    delay: 2000,
  },
  removeOnComplete: {
    count: 100,
    age: 24 * 60 * 60,
  },
  removeOnFail: {
    count: 200,
    age: 7 * 24 * 60 * 60,
  },
};

let queueInstance = null;
let workerInstance = null;
let queueConnection = null;
let workerConnection = null;

function ensureQueue() {
  if (!isRedisConfigured()) {
    return null;
  }

  if (!queueInstance) {
    queueConnection = createBullMqConnection();
    queueInstance = new Queue(REMINDER_QUEUE_NAME, {
      connection: queueConnection,
      defaultJobOptions: REMINDER_JOB_OPTIONS,
    });
  }

  return queueInstance;
}

export async function startReminderWorker() {
  if (!isRedisConfigured()) {
    return null;
  }

  const queue = ensureQueue();

  if (!workerInstance) {
    workerConnection = createBullMqConnection();
    workerInstance = new Worker(
      REMINDER_QUEUE_NAME,
      async (job) => {
        const date = job.data?.date || getTodayInTimezone();
        const doctorId = job.data?.doctorId || null;
        return runDailyReminderCheck({
          date,
          doctorId,
          jobId: job.id ? String(job.id) : null,
        });
      },
      {
        connection: workerConnection,
        concurrency: 1,
      }
    );

    workerInstance.on('failed', (job, err) => {
      if (!env.isTest) {
        console.error(
          `[BullMQ:${REMINDER_QUEUE_NAME}] Job ${job?.id} (attempt ${job?.attemptsMade ?? 1}) failed:`,
          err?.message || 'Worker job failure'
        );
      }
    });
  }

  await queue.upsertJobScheduler(
    REMINDER_SCHEDULER_ID,
    {
      pattern: env.REMINDER_CRON,
      tz: env.APP_TIMEZONE,
    },
    {
      name: REMINDER_JOB_NAME,
      data: {},
      opts: REMINDER_JOB_OPTIONS,
    }
  );

  return { queue, worker: workerInstance };
}

export async function enqueueDailyReminderJob({
  date = getTodayInTimezone(),
  doctorId = null,
} = {}) {
  if (isRedisConfigured() && !env.isTest) {
    try {
      const queue = ensureQueue();
      const job = await queue.add(
        REMINDER_JOB_NAME,
        { date, ...(doctorId ? { doctorId } : {}) },
        REMINDER_JOB_OPTIONS
      );
      return {
        mode: 'queued',
        jobId: String(job.id),
        date,
      };
    } catch (err) {
      if (!env.isTest) {
        console.warn(
          `[BullMQ:${REMINDER_QUEUE_NAME}] Redis queue unavailable; falling back to inline check:`,
          err?.message || 'Queue unavailable'
        );
      }
    }
  }

  const result = await runDailyReminderCheck({
    date,
    doctorId,
    jobId: 'inline-fallback',
    logger: env.isTest ? { info() {} } : console,
  });

  return {
    mode: 'inline',
    date,
    result,
  };
}

export async function stopReminderWorker() {
  if (workerInstance) {
    const worker = workerInstance;
    workerInstance = null;
    try {
      await worker.close();
    } catch {
      // Ignore shutdown error when Redis was unreachable
    }
  }

  if (queueInstance) {
    const queue = queueInstance;
    queueInstance = null;
    try {
      await queue.close();
    } catch {
      // Ignore shutdown error when Redis was unreachable
    }
  }

  for (const conn of [workerConnection, queueConnection]) {
    if (!conn) continue;
    try {
      await conn.quit();
    } catch {
      conn.disconnect();
    }
  }

  workerConnection = null;
  queueConnection = null;
}
