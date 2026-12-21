import { pool } from '../../src/config/db.js';
import { runMigrations } from '../../src/database/migrate.js';

let migrated = false;

export async function ensureTestSchema() {
  if (!migrated) {
    await runMigrations(pool);
    migrated = true;
  }
}

export async function resetTestDb() {
  await ensureTestSchema();
  await pool.query(
    'TRUNCATE TABLE reminder_logs, doctor_patients, readings, users, session RESTART IDENTITY CASCADE'
  );
}

export async function closeTestDb() {
  await pool.end();
}
