import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';
import { pool } from '../config/db.js';
import { env } from '../config/env.js';
import {
  enumerateDates,
  getMonthToDateRange,
  getPreviousMonthRange,
  getTodayInTimezone,
} from '../utils/date.js';
import { runMigrations } from './migrate.js';

const __filename = fileURLToPath(import.meta.url);

const DEMO_USERS = [
  {
    name: 'Aarav Sharma',
    email: 'demo@sweety.app',
    password: 'DemoPass123!',
    role: 'PATIENT',
    seedReadings: true,
    todaySlots: 2,
  },
  {
    name: 'Priya Nair',
    email: 'priya@sweety.app',
    password: 'DemoPass123!',
    role: 'PATIENT',
    seedReadings: true,
    todaySlots: 3,
  },
  {
    name: 'Alex Verma',
    email: 'alex@sweety.app',
    password: 'DemoPass123!',
    role: 'PATIENT',
    seedReadings: true,
    todaySlots: 2,
  },
  {
    name: 'Dr. Meera Kulkarni',
    email: 'doctor@sweety.app',
    password: 'DemoPass123!',
    role: 'DOCTOR',
    seedReadings: false,
    todaySlots: 0,
  },
];

// Assign Aarav and Priya to Dr. Meera; leave Alex unassigned for isolation testing
const DEMO_ASSIGNMENTS = [
  { doctorEmail: 'doctor@sweety.app', patientEmail: 'demo@sweety.app' },
  { doctorEmail: 'doctor@sweety.app', patientEmail: 'priya@sweety.app' },
];

function deterministicOffset(seed, spread) {
  const hash = ((seed * 1103515245 + 12345) >>> 16) % (spread * 2 + 1);
  return hash - spread;
}

function buildReadingsForUser(today, userOffset = 0, todaySlots = 2) {
  const readings = [];
  const prevRange = getPreviousMonthRange(today);
  const mtdRange = getMonthToDateRange(today);

  const prevDates = enumerateDates(prevRange.startDate, prevRange.endDate);
  const mtdDates = enumerateDates(mtdRange.startDate, mtdRange.endDate);

  // Previous month: skip 4 days to demonstrate honest gap handling on charts
  prevDates.forEach((date, idx) => {
    if (idx === 4 || idx === 11 || idx === 18 || idx === 25) return;
    const base = idx + userOffset * 7;

    readings.push({
      date,
      slot: 'MORNING_FASTING',
      value: 98 + deterministicOffset(base + 1, 14),
    });
    readings.push({
      date,
      slot: 'AFTER_BREAKFAST',
      value: 142 + deterministicOffset(base + 2, 18),
    });
    if (idx % 3 !== 0) {
      readings.push({
        date,
        slot: 'AFTER_LUNCH',
        value: 156 + deterministicOffset(base + 3, 22),
      });
    }
    if (idx % 2 === 0) {
      readings.push({
        date,
        slot: 'AFTER_DINNER',
        value: 136 + deterministicOffset(base + 4, 16),
      });
    }
  });

  // Month-to-date: include full 4/4 days and leave open slots today for interactive & reminder testing
  mtdDates.forEach((date, idx) => {
    const base = 100 + idx + userOffset * 11;
    if (date === today) {
      const todayTemplates = [
        { slot: 'MORNING_FASTING', value: 104 + userOffset * 6 },
        { slot: 'AFTER_BREAKFAST', value: 138 + userOffset * 8 },
        { slot: 'AFTER_LUNCH', value: 162 + userOffset * 7 },
        { slot: 'AFTER_DINNER', value: 134 + userOffset * 5 },
      ];
      for (let s = 0; s < Math.min(todaySlots, todayTemplates.length); s += 1) {
        readings.push({
          date,
          slot: todayTemplates[s].slot,
          value: todayTemplates[s].value,
        });
      }
      return;
    }

    // Skip one mid-month day for realism when MTD has >= 5 days
    if (idx === 3 && mtdDates.length >= 5) return;

    readings.push({
      date,
      slot: 'MORNING_FASTING',
      value: 96 + deterministicOffset(base + 1, 12),
    });
    readings.push({
      date,
      slot: 'AFTER_BREAKFAST',
      value: 140 + deterministicOffset(base + 2, 15),
    });
    readings.push({
      date,
      slot: 'AFTER_LUNCH',
      value: 152 + deterministicOffset(base + 3, 18),
    });
    // Guarantee full 4/4 days (including yesterday when available)
    if (idx % 2 === 0 || idx === mtdDates.length - 2) {
      readings.push({
        date,
        slot: 'AFTER_DINNER',
        value: 132 + deterministicOffset(base + 4, 14),
      });
    }
  });

  return readings;
}

export async function seedDatabase(dbPool = pool, { nodeEnv = env.NODE_ENV } = {}) {
  if (nodeEnv === 'production') {
    throw new Error('Demo database seeding is disabled in production.');
  }

  await runMigrations(dbPool);
  const today = getTodayInTimezone();

  const summary = [];
  const userIdsByEmail = new Map();

  for (let i = 0; i < DEMO_USERS.length; i += 1) {
    const demo = DEMO_USERS[i];
    const passwordHash = await bcrypt.hash(demo.password, 12);

    await dbPool.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET role = EXCLUDED.role`,
      [demo.name, demo.email, passwordHash, demo.role]
    );

    const userRes = await dbPool.query('SELECT id FROM users WHERE email = $1', [
      demo.email,
    ]);
    const userId = userRes.rows[0].id;
    userIdsByEmail.set(demo.email, userId);

    if (!demo.seedReadings) {
      summary.push({ email: demo.email, role: demo.role, attempted: 0, inserted: 0 });
      continue;
    }

    const entries = buildReadingsForUser(today, i, demo.todaySlots);
    let inserted = 0;

    for (const entry of entries) {
      const res = await dbPool.query(
        `INSERT INTO readings (user_id, reading_date, time_slot, glucose_value)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, reading_date, time_slot) DO NOTHING`,
        [userId, entry.date, entry.slot, entry.value]
      );
      inserted += res.rowCount;
    }

    summary.push({
      email: demo.email,
      role: demo.role,
      attempted: entries.length,
      inserted,
    });
  }

  for (const assignment of DEMO_ASSIGNMENTS) {
    const doctorId = userIdsByEmail.get(assignment.doctorEmail);
    const patientId = userIdsByEmail.get(assignment.patientEmail);
    if (doctorId && patientId) {
      await dbPool.query(
        `INSERT INTO doctor_patients (doctor_id, patient_id)
         VALUES ($1, $2)
         ON CONFLICT (doctor_id, patient_id) DO NOTHING`,
        [doctorId, patientId]
      );
    }
  }

  return summary;
}

const isCli =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isCli) {
  seedDatabase()
    .then((summary) => {
      for (const row of summary) {
        console.log(
          `Seeded ${row.email} (${row.role}): ${row.inserted} new readings (${row.attempted} total defined).`
        );
      }
      console.log(
        'Demo patient credentials: demo@sweety.app / DemoPass123!, priya@sweety.app / DemoPass123!, alex@sweety.app / DemoPass123! (unassigned)'
      );
      console.log('Demo doctor credentials:  doctor@sweety.app / DemoPass123! (assigned Aarav & Priya)');
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
