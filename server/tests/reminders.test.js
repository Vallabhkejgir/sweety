import bcrypt from 'bcrypt';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { query } from '../src/config/db.js';
import { runDailyReminderCheck } from '../src/jobs/dailyReminder.service.js';
import { createAuthenticatedAgent } from './helpers/authHelper.js';
import { resetTestDb } from './helpers/testDb.js';

const app = createApp();

describe('Daily Reminder Background Job & API', () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  it('logs reminders for patients with fewer than 4 readings, skips full 4/4 patients and doctors, and is idempotent per date', async () => {
    const targetDate = '2026-10-15';

    const incompletePatient = await createAuthenticatedAgent(app, {
      name: 'Incomplete Patient',
      email: 'incomplete@sweety.app',
    });
    const fullPatient = await createAuthenticatedAgent(app, {
      name: 'Complete Patient',
      email: 'complete@sweety.app',
    });

    // Incomplete patient logs only 2 readings
    await incompletePatient.agent.post('/api/readings').send({
      readingDate: targetDate,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 102,
    });
    await incompletePatient.agent.post('/api/readings').send({
      readingDate: targetDate,
      timeSlot: 'AFTER_BREAKFAST',
      glucoseValue: 138,
    });

    // Complete patient logs all 4 readings
    for (const [slot, val] of [
      ['MORNING_FASTING', 96],
      ['AFTER_BREAKFAST', 134],
      ['AFTER_LUNCH', 148],
      ['AFTER_DINNER', 129],
    ]) {
      await fullPatient.agent.post('/api/readings').send({
        readingDate: targetDate,
        timeSlot: slot,
        glucoseValue: val,
      });
    }

    // Create a doctor account with 0 readings — must NEVER receive patient reminders
    const docHash = await bcrypt.hash('DemoPass123!', 10);
    await query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'DOCTOR')`,
      ['Dr. Test', 'dr-test@sweety.app', docHash]
    );

    const logger = { info: vi.fn() };
    const firstRun = await runDailyReminderCheck({
      date: targetDate,
      jobId: 'job-1',
      logger,
    });

    expect(firstRun.checkedPatients).toBe(2);
    expect(firstRun.incompletePatients).toBe(1);
    expect(firstRun.remindersLogged).toBe(1);
    expect(firstRun.skippedExisting).toBe(0);
    expect(firstRun.reminders).toHaveLength(1);
    expect(firstRun.reminders[0]).toMatchObject({
      userId: incompletePatient.user.id,
      reminderDate: targetDate,
      readingCount: 2,
      jobId: 'job-1',
    });
    expect(firstRun.reminders[0].message).toContain('2/4');
    expect(logger.info).toHaveBeenCalledTimes(1);

    // Re-running for the same date must be idempotent
    const secondRun = await runDailyReminderCheck({
      date: targetDate,
      jobId: 'job-2',
      logger,
    });
    expect(secondRun.remindersLogged).toBe(0);
    expect(secondRun.skippedExisting).toBe(1);
    expect(secondRun.reminders).toHaveLength(0);

    // Patient API returns only the authenticated patient's reminder logs
    const myReminders = await incompletePatient.agent.get('/api/reminders');
    expect(myReminders.status).toBe(200);
    expect(myReminders.body.reminders).toHaveLength(1);
    expect(myReminders.body.reminders[0].reminderDate).toBe(targetDate);

    const fullReminders = await fullPatient.agent.get('/api/reminders');
    expect(fullReminders.status).toBe(200);
    expect(fullReminders.body.reminders).toEqual([]);
  });
});
