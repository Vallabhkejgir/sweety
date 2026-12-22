import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { query } from '../src/config/db.js';
import {
  resetReportCacheClient,
  setReportCacheClient,
} from '../src/modules/reports/reports.cache.js';
import { createAuthenticatedAgent } from './helpers/authHelper.js';
import { resetTestDb } from './helpers/testDb.js';

const app = createApp();

async function createDoctorAgent({
  name = 'Dr. Meera Kulkarni',
  email = 'doctor@sweety.app',
  password = 'DoctorPassword123!',
} = {}) {
  const passwordHash = await bcrypt.hash(password, 10);
  const res = await query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'DOCTOR')
     RETURNING id, name, email, role`,
    [name, email, passwordHash]
  );
  const doctor = res.rows[0];

  const agent = request.agent(app);
  const loginRes = await agent.post('/api/auth/login').send({ email, password });
  if (loginRes.status !== 200) {
    throw new Error(`Doctor login failed: ${loginRes.status}`);
  }

  return { agent, doctor: loginRes.body.user };
}

function createSimpleRedisMock() {
  const strings = new Map();
  const sets = new Map();
  return {
    status: 'ready',
    async get(k) {
      return strings.has(k) ? strings.get(k) : null;
    },
    async set(k, v) {
      strings.set(k, v);
      return 'OK';
    },
    async sadd(sk, m) {
      if (!sets.has(sk)) sets.set(sk, new Set());
      sets.get(sk).add(m);
      return 1;
    },
    async expire() {
      return 1;
    },
    async smembers(sk) {
      return sets.has(sk) ? Array.from(sets.get(sk)) : [];
    },
    async del(...keys) {
      for (const k of keys) {
        strings.delete(k);
        sets.delete(k);
      }
      return keys.length;
    },
  };
}

describe('Doctor Role & Assigned Patient Reports API', () => {
  beforeEach(async () => {
    await resetTestDb();
    resetReportCacheClient();
  });

  afterEach(() => {
    resetReportCacheClient();
  });

  it('enforces RBAC: rejects unauthenticated (401), rejects patients (403), and forces PATIENT role on public register', async () => {
    const unauth = await request(app).get('/api/doctor/patients');
    expect(unauth.status).toBe(401);

    // Attempt privilege escalation via public registration payload
    const agent = request.agent(app);
    const regRes = await agent.post('/api/auth/register').send({
      name: 'Sneaky User',
      email: 'sneaky@sweety.app',
      password: 'StrongPassword123!',
      role: 'DOCTOR',
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.user.role).toBe('PATIENT');

    const forbidden = await agent.get('/api/doctor/patients');
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');
  });

  it('allows a doctor to inspect assigned patients and their reports while blocking unassigned patients (403)', async () => {
    setReportCacheClient(createSimpleRedisMock());

    const { agent: doctorAgent, doctor } = await createDoctorAgent();
    expect(doctor.role).toBe('DOCTOR');

    const assignedPatient = await createAuthenticatedAgent(app, {
      name: 'Aarav Sharma',
      email: 'aarav@sweety.app',
    });
    const unassignedPatient = await createAuthenticatedAgent(app, {
      name: 'Alex Verma',
      email: 'alex@sweety.app',
    });

    await query(
      `INSERT INTO doctor_patients (doctor_id, patient_id) VALUES ($1, $2)`,
      [doctor.id, assignedPatient.user.id]
    );

    await assignedPatient.agent.post('/api/readings').send({
      readingDate: '2026-10-15',
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 102,
    });
    await assignedPatient.agent.post('/api/readings').send({
      readingDate: '2026-09-20',
      timeSlot: 'AFTER_LUNCH',
      glucoseValue: 148,
    });
    await unassignedPatient.agent.post('/api/readings').send({
      readingDate: '2026-10-15',
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 210,
    });

    // Roster contains ONLY assigned patient
    const rosterRes = await doctorAgent.get('/api/doctor/patients');
    expect(rosterRes.status).toBe(200);
    expect(rosterRes.body.patients).toHaveLength(1);
    expect(rosterRes.body.patients[0]).toMatchObject({
      id: assignedPatient.user.id,
      name: 'Aarav Sharma',
      email: 'aarav@sweety.app',
    });
    expect(rosterRes.body.summary.totalPatients).toBe(1);

    // Assigned patient daily report (MISS -> HIT -> invalidated when patient adds reading -> MISS)
    const dailyMiss = await doctorAgent.get(
      `/api/doctor/patients/${assignedPatient.user.id}/reports/daily?date=2026-10-15`
    );
    expect(dailyMiss.status).toBe(200);
    expect(dailyMiss.headers['x-cache']).toBe('MISS');
    expect(dailyMiss.body.patient).toMatchObject({
      id: assignedPatient.user.id,
      name: 'Aarav Sharma',
    });
    expect(dailyMiss.body.stats.average).toBe(102);

    const dailyHit = await doctorAgent.get(
      `/api/doctor/patients/${assignedPatient.user.id}/reports/daily?date=2026-10-15`
    );
    expect(dailyHit.status).toBe(200);
    expect(dailyHit.headers['x-cache']).toBe('HIT');

    // Patient logs another reading -> invalidates cache for doctor report view too
    await assignedPatient.agent.post('/api/readings').send({
      readingDate: '2026-10-15',
      timeSlot: 'AFTER_BREAKFAST',
      glucoseValue: 138,
    });

    const dailyAfterPatientUpdate = await doctorAgent.get(
      `/api/doctor/patients/${assignedPatient.user.id}/reports/daily?date=2026-10-15`
    );
    expect(dailyAfterPatientUpdate.status).toBe(200);
    expect(dailyAfterPatientUpdate.headers['x-cache']).toBe('MISS');
    expect(dailyAfterPatientUpdate.body.stats.average).toBe(120);

    // Month-to-date and previous-month reports work for assigned patient
    const mtdRes = await doctorAgent.get(
      `/api/doctor/patients/${assignedPatient.user.id}/reports/month-to-date?date=2026-10-15`
    );
    expect(mtdRes.status).toBe(200);
    expect(mtdRes.body.stats.count).toBe(2);

    const monthlyRes = await doctorAgent.get(
      `/api/doctor/patients/${assignedPatient.user.id}/reports/monthly?date=2026-10-15`
    );
    expect(monthlyRes.status).toBe(200);
    expect(monthlyRes.body.stats.average).toBe(148);

    // Warm unassigned patient's own daily report in Redis first, then confirm doctor is STILL blocked with 403 before any cache read
    const warmUnassigned = await unassignedPatient.agent.get(
      '/api/reports/daily?date=2026-10-15'
    );
    expect(warmUnassigned.status).toBe(200);
    const hitUnassigned = await unassignedPatient.agent.get(
      '/api/reports/daily?date=2026-10-15'
    );
    expect(hitUnassigned.headers['x-cache']).toBe('HIT');

    // Unassigned patient report is strictly blocked with 403 even when cached
    const unassignedRes = await doctorAgent.get(
      `/api/doctor/patients/${unassignedPatient.user.id}/reports/daily?date=2026-10-15`
    );
    expect(unassignedRes.status).toBe(403);
    expect(unassignedRes.body.error.code).toBe('PATIENT_NOT_ASSIGNED');
    expect(unassignedRes.headers['x-cache']).toBeUndefined();

    // Malformed UUID returns 400
    const badIdRes = await doctorAgent.get(
      '/api/doctor/patients/not-a-uuid/reports/daily?date=2026-10-15'
    );
    expect(badIdRes.status).toBe(400);
    expect(badIdRes.body.error.code).toBe('INVALID_PATIENT_ID');
  });

  it('triggers daily reminders and exposes reminder logs only for assigned patients', async () => {
    const { agent: doctorAgent, doctor } = await createDoctorAgent();
    const assignedPatient = await createAuthenticatedAgent(app, {
      name: 'Assigned Patient',
      email: 'assigned@sweety.app',
    });
    const unassignedPatient = await createAuthenticatedAgent(app, {
      name: 'Unassigned Patient',
      email: 'unassigned@sweety.app',
    });

    await query(
      `INSERT INTO doctor_patients (doctor_id, patient_id) VALUES ($1, $2)`,
      [doctor.id, assignedPatient.user.id]
    );

    const runRes = await doctorAgent
      .post('/api/doctor/reminders/run')
      .send({ date: '2026-10-15' });
    expect(runRes.status).toBe(200);
    expect(runRes.body.mode).toBe('inline');
    // Doctor-triggered reminder run is restricted strictly to assigned patients
    expect(runRes.body.result.checkedPatients).toBe(1);
    expect(runRes.body.result.incompletePatients).toBe(1);
    expect(runRes.body.result.remindersLogged).toBe(1);

    const unassignedLogs = await query(
      'SELECT COUNT(*)::int AS cnt FROM reminder_logs WHERE user_id = $1',
      [unassignedPatient.user.id]
    );
    expect(unassignedLogs.rows[0].cnt).toBe(0);

    const remindersRes = await doctorAgent.get('/api/doctor/reminders');
    expect(remindersRes.status).toBe(200);
    expect(remindersRes.body.reminders).toHaveLength(1);
    expect(remindersRes.body.reminders[0].userId).toBe(assignedPatient.user.id);
    expect(remindersRes.body.reminders[0].userId).not.toBe(unassignedPatient.user.id);
  });
});
