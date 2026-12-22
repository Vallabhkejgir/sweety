import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getTodayInTimezone, shiftDateByDays } from '../src/utils/date.js';
import { createAuthenticatedAgent } from './helpers/authHelper.js';
import { resetTestDb } from './helpers/testDb.js';

const app = createApp();

describe('Readings API & Validation Rules', () => {
  const today = getTodayInTimezone();
  const yesterday = shiftDateByDays(today, -1);
  const tomorrow = shiftDateByDays(today, 1);

  beforeEach(async () => {
    await resetTestDb();
  });

  it('blocks unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/readings');
    expect(res.status).toBe(401);
  });

  it('supports create, view, update, and delete while returning exact YYYY-MM-DD dates', async () => {
    const { agent } = await createAuthenticatedAgent(app);

    const created = await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 108,
    });
    expect(created.status).toBe(201);
    expect(created.body.reading).toMatchObject({
      readingDate: today,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 108,
    });

    const id = created.body.reading.id;

    const fetched = await agent.get(`/api/readings/${id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.reading.glucoseValue).toBe(108);

    const updated = await agent.patch(`/api/readings/${id}`).send({
      glucoseValue: 114,
      timeSlot: 'AFTER_BREAKFAST',
    });
    expect(updated.status).toBe(200);
    expect(updated.body.reading).toMatchObject({
      readingDate: today,
      timeSlot: 'AFTER_BREAKFAST',
      glucoseValue: 114,
    });

    const deleted = await agent.delete(`/api/readings/${id}`);
    expect(deleted.status).toBe(204);

    const afterDelete = await agent.get(`/api/readings/${id}`);
    expect(afterDelete.status).toBe(404);
  });

  it('enforces Rule 1 (value required) and Rule 2 (whole number between 40 and 600)', async () => {
    const { agent } = await createAuthenticatedAgent(app);

    // Missing / empty value
    const missing = await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'MORNING_FASTING',
    });
    expect(missing.status).toBe(400);
    expect(missing.body.error.message).toBe('Please enter a glucose value.');

    const emptyStr = await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: '',
    });
    expect(emptyStr.status).toBe(400);
    expect(emptyStr.body.error.message).toBe('Please enter a glucose value.');

    const whitespaceOnly = await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: '    ',
    });
    expect(whitespaceOnly.status).toBe(400);
    expect(whitespaceOnly.body.error.message).toBe('Please enter a glucose value.');

    // Decimal (numeric and string) and non-integer types
    const decimal = await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 120.5,
    });
    expect(decimal.status).toBe(400);
    expect(decimal.body.error.message).toBe('Please enter a whole number.');

    const decimalString = await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: '125.5',
    });
    expect(decimalString.status).toBe(400);
    expect(decimalString.body.error.message).toBe('Please enter a whole number.');

    const tooLow = await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 39,
    });
    expect(tooLow.status).toBe(400);
    expect(tooLow.body.error.message).toBe('Value must be between 40 and 600 mg/dl.');

    const tooHigh = await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 601,
    });
    expect(tooHigh.status).toBe(400);
    expect(tooHigh.body.error.message).toBe('Value must be between 40 and 600 mg/dl.');

    // Exact inclusive boundaries 40 and 600 pass
    const minOk = await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 40,
    });
    expect(minOk.status).toBe(201);

    const maxOk = await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'AFTER_DINNER',
      glucoseValue: 600,
    });
    expect(maxOk.status).toBe(201);
  });

  it('enforces Rule 3 (duplicate slot), Rule 4 (max 4 per day precedence), and PATCH edge cases', async () => {
    const { agent } = await createAuthenticatedAgent(app);

    const r1 = await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'AFTER_LUNCH',
      glucoseValue: 150,
    });
    expect(r1.status).toBe(201);

    // Duplicate slot when day has <4 readings -> exact slot message
    const dupSlot = await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'AFTER_LUNCH',
      glucoseValue: 155,
    });
    expect(dupSlot.status).toBe(409);
    expect(dupSlot.body.error.code).toBe('DUPLICATE_SLOT');
    expect(dupSlot.body.error.message).toBe(
      'You already have an After lunch reading for this date.'
    );

    // Fill remaining 3 slots for today
    await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 100,
    });
    await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'AFTER_BREAKFAST',
      glucoseValue: 138,
    });
    await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'AFTER_DINNER',
      glucoseValue: 132,
    });

    // 5th reading on a full 4/4 day MUST return daily-limit error, not duplicate slot
    const fifth = await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'AFTER_LUNCH',
      glucoseValue: 165,
    });
    expect(fifth.status).toBe(409);
    expect(fifth.body.error.code).toBe('DAILY_LIMIT_EXCEEDED');
    expect(fifth.body.error.message).toBe('You can add only 4 readings per day.');

    // Editing value on a full 4/4 day MUST still succeed
    const editSameDay = await agent
      .patch(`/api/readings/${r1.body.reading.id}`)
      .send({ glucoseValue: 162 });
    expect(editSameDay.status).toBe(200);
    expect(editSameDay.body.reading.glucoseValue).toBe(162);

    // Create a reading on yesterday and try moving it onto full today -> DAILY_LIMIT_EXCEEDED
    const yReading = await agent.post('/api/readings').send({
      readingDate: yesterday,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 98,
    });
    const moveToFull = await agent
      .patch(`/api/readings/${yReading.body.reading.id}`)
      .send({ readingDate: today });
    expect(moveToFull.status).toBe(409);
    expect(moveToFull.body.error.code).toBe('DAILY_LIMIT_EXCEEDED');
    expect(moveToFull.body.error.message).toBe('You can add only 4 readings per day.');
  });

  it('prevents concurrent duplicate slot submissions cleanly via DB constraint', async () => {
    const { agent } = await createAuthenticatedAgent(app);

    const [resA, resB] = await Promise.all([
      agent.post('/api/readings').send({
        readingDate: today,
        timeSlot: 'MORNING_FASTING',
        glucoseValue: 105,
      }),
      agent.post('/api/readings').send({
        readingDate: today,
        timeSlot: 'MORNING_FASTING',
        glucoseValue: 110,
      }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([201, 409]);
    const conflictRes = resA.status === 409 ? resA : resB;
    expect(conflictRes.body.error.code).toBe('DUPLICATE_SLOT');
  });

  it('serializes concurrent create and move requests so a day cannot race past 4 readings or duplicate a slot', async () => {
    const { agent } = await createAuthenticatedAgent(app);

    // Seed 3 slots on today and 1 reading on yesterday
    await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 98,
    });
    await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'AFTER_BREAKFAST',
      glucoseValue: 132,
    });
    await agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'AFTER_LUNCH',
      glucoseValue: 148,
    });
    const yRes = await agent.post('/api/readings').send({
      readingDate: yesterday,
      timeSlot: 'AFTER_DINNER',
      glucoseValue: 128,
    });

    // Concurrently create AFTER_DINNER on today AND move yesterday's reading onto today
    const [createRes, moveRes] = await Promise.all([
      agent.post('/api/readings').send({
        readingDate: today,
        timeSlot: 'AFTER_DINNER',
        glucoseValue: 136,
      }),
      agent.patch(`/api/readings/${yRes.body.reading.id}`).send({
        readingDate: today,
        timeSlot: 'AFTER_DINNER',
      }),
    ]);

    const statuses = [createRes.status, moveRes.status].sort();
    expect(statuses[0]).toBeGreaterThanOrEqual(200);
    expect(statuses[0]).toBeLessThan(300);
    expect(statuses[1]).toBe(409);

    const conflict = createRes.status === 409 ? createRes : moveRes;
    expect(conflict.body.error.code).toBe('DAILY_LIMIT_EXCEEDED');

    const dayList = await agent.get(`/api/readings?from=${today}&to=${today}`);
    expect(dayList.body.data).toHaveLength(4);
  });

  it('enforces Rule 5 (future date prevention) and rejects invalid calendar dates', async () => {
    const { agent } = await createAuthenticatedAgent(app);

    const future = await agent.post('/api/readings').send({
      readingDate: tomorrow,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 102,
    });
    expect(future.status).toBe(400);
    expect(future.body.error.message).toBe('Date cannot be in the future.');

    const invalidDate = await agent.post('/api/readings').send({
      readingDate: '2026-02-30',
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 102,
    });
    expect(invalidDate.status).toBe(400);
    expect(invalidDate.body.error.message).toBe('Please enter a valid date.');
  });

  it('isolates readings strictly per user and validates UUID path params', async () => {
    const userA = await createAuthenticatedAgent(app, { email: 'a@sweety.app' });
    const userB = await createAuthenticatedAgent(app, { email: 'b@sweety.app' });

    const created = await userA.agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 112,
    });
    const id = created.body.reading.id;

    // User B can add the same date & slot for themselves
    const userBCreate = await userB.agent.post('/api/readings').send({
      readingDate: today,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 96,
    });
    expect(userBCreate.status).toBe(201);

    // User B cannot view, edit, or delete User A's reading
    expect((await userB.agent.get(`/api/readings/${id}`)).status).toBe(404);
    expect(
      (await userB.agent.patch(`/api/readings/${id}`).send({ glucoseValue: 120 })).status
    ).toBe(404);
    expect((await userB.agent.delete(`/api/readings/${id}`)).status).toBe(404);

    // Malformed UUID returns 400 cleanly
    expect((await userA.agent.get('/api/readings/not-a-uuid')).status).toBe(400);
  });

  it('paginates and filters readings cleanly', async () => {
    const { agent } = await createAuthenticatedAgent(app);

    for (let i = 0; i < 6; i += 1) {
      const date = shiftDateByDays(today, -i);
      await agent.post('/api/readings').send({
        readingDate: date,
        timeSlot: i % 2 === 0 ? 'MORNING_FASTING' : 'AFTER_LUNCH',
        glucoseValue: 100 + i * 5,
      });
    }

    const page1 = await agent.get('/api/readings?page=1&limit=4');
    expect(page1.status).toBe(200);
    expect(page1.body.data).toHaveLength(4);
    expect(page1.body.pagination).toEqual({
      page: 1,
      limit: 4,
      totalItems: 6,
      totalPages: 2,
    });

    const page2 = await agent.get('/api/readings?page=2&limit=4');
    expect(page2.status).toBe(200);
    expect(page2.body.data).toHaveLength(2);

    const slotFiltered = await agent.get('/api/readings?slot=AFTER_LUNCH');
    expect(slotFiltered.status).toBe(200);
    expect(slotFiltered.body.data).toHaveLength(3);
    expect(slotFiltered.body.data.every((r) => r.timeSlot === 'AFTER_LUNCH')).toBe(true);
  });
});
