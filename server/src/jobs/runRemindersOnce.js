import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../config/db.js';
import { runMigrations } from '../database/migrate.js';
import { getTodayInTimezone, isValidCalendarDate } from '../utils/date.js';
import { runDailyReminderCheck } from './dailyReminder.service.js';

const __filename = fileURLToPath(import.meta.url);

async function main() {
  const argDate = process.argv[2];
  const date = argDate || getTodayInTimezone();

  if (!isValidCalendarDate(date)) {
    throw new Error(`Invalid date argument "${date}". Expected YYYY-MM-DD.`);
  }

  await runMigrations(pool);
  const summary = await runDailyReminderCheck({ date, jobId: 'cli-manual' });
  console.log(
    `Daily reminder check for ${summary.date}: checked ${summary.checkedPatients} patients, ` +
      `${summary.incompletePatients} with <4 readings, ${summary.remindersLogged} reminders logged, ` +
      `${summary.skippedExisting} already logged.`
  );
}

const isCli =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isCli) {
  main()
    .catch((err) => {
      console.error('Daily reminder job failed:', err.message || err);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
