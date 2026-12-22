import { query } from '../config/db.js';
import { MAX_READINGS_PER_DAY } from '../constants/readings.js';
import { getTodayInTimezone } from '../utils/date.js';

function mapReminderRow(row) {
  return {
    id: row.id,
    userId: row.user_id,
    reminderDate: row.reminder_date,
    readingCount: Number(row.reading_count),
    message: row.message,
    jobId: row.job_id,
    createdAt: row.created_at,
    ...(row.patient_name !== undefined ? { patientName: row.patient_name } : {}),
    ...(row.patient_email !== undefined ? { patientEmail: row.patient_email } : {}),
  };
}

export async function runDailyReminderCheck({
  date = getTodayInTimezone(),
  doctorId = null,
  jobId = null,
  logger = console,
} = {}) {
  const totalRes = doctorId
    ? await query(
        `SELECT COUNT(*)::int AS total
         FROM users u
         INNER JOIN doctor_patients dp
           ON dp.patient_id = u.id
          AND dp.doctor_id = $1
         WHERE u.role = 'PATIENT'`,
        [doctorId]
      )
    : await query(
        `SELECT COUNT(*)::int AS total
         FROM users
         WHERE role = 'PATIENT'`
      );
  const checkedPatients = totalRes.rows[0]?.total ?? 0;

  const incompleteRes = doctorId
    ? await query(
        `SELECT u.id, u.name, u.email, COUNT(r.id)::int AS reading_count
         FROM users u
         INNER JOIN doctor_patients dp
           ON dp.patient_id = u.id
          AND dp.doctor_id = $3
         LEFT JOIN readings r
           ON r.user_id = u.id
          AND r.reading_date = $1
         WHERE u.role = 'PATIENT'
         GROUP BY u.id, u.name, u.email
         HAVING COUNT(r.id) < $2
         ORDER BY u.email ASC`,
        [date, MAX_READINGS_PER_DAY, doctorId]
      )
    : await query(
        `SELECT u.id, u.name, u.email, COUNT(r.id)::int AS reading_count
         FROM users u
         LEFT JOIN readings r
           ON r.user_id = u.id
          AND r.reading_date = $1
         WHERE u.role = 'PATIENT'
         GROUP BY u.id, u.name, u.email
         HAVING COUNT(r.id) < $2
         ORDER BY u.email ASC`,
        [date, MAX_READINGS_PER_DAY]
      );

  let remindersLogged = 0;
  let skippedExisting = 0;
  const reminders = [];

  for (const patient of incompleteRes.rows) {
    const count = Number(patient.reading_count);
    const remaining = MAX_READINGS_PER_DAY - count;
    const message = `Daily reminder: ${patient.name} has ${count}/${MAX_READINGS_PER_DAY} glucose readings logged for ${date} (${remaining} remaining).`;

    const insertRes = await query(
      `INSERT INTO reminder_logs (user_id, reminder_date, reading_count, message, job_id)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, reminder_date) DO NOTHING
       RETURNING id, user_id, reminder_date, reading_count, message, job_id, created_at`,
      [patient.id, date, count, message, jobId]
    );

    if (insertRes.rowCount === 1) {
      remindersLogged += 1;
      if (logger && typeof logger.info === 'function') {
        logger.info(`[DailyReminder] ${message}`);
      }
      reminders.push(
        mapReminderRow({
          ...insertRes.rows[0],
          patient_name: patient.name,
          patient_email: patient.email,
        })
      );
    } else {
      skippedExisting += 1;
    }
  }

  return {
    date,
    checkedPatients,
    incompletePatients: incompleteRes.rows.length,
    remindersLogged,
    skippedExisting,
    reminders,
  };
}

export async function listReminderLogsForUser(userId, limit = 10) {
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 50);
  const res = await query(
    `SELECT id, user_id, reminder_date, reading_count, message, job_id, created_at
     FROM reminder_logs
     WHERE user_id = $1
     ORDER BY reminder_date DESC, created_at DESC
     LIMIT $2`,
    [userId, safeLimit]
  );
  return res.rows.map(mapReminderRow);
}

export async function listReminderLogsForDoctor(doctorId, limit = 20) {
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const res = await query(
    `SELECT rl.id,
            rl.user_id,
            rl.reminder_date,
            rl.reading_count,
            rl.message,
            rl.job_id,
            rl.created_at,
            u.name AS patient_name,
            u.email AS patient_email
     FROM reminder_logs rl
     INNER JOIN doctor_patients dp
       ON dp.patient_id = rl.user_id
      AND dp.doctor_id = $1
     INNER JOIN users u
       ON u.id = rl.user_id
     ORDER BY rl.reminder_date DESC, rl.created_at DESC
     LIMIT $2`,
    [doctorId, safeLimit]
  );
  return res.rows.map(mapReminderRow);
}
