import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuthenticatedAgent } from './helpers/authHelper.js';
import { resetTestDb } from './helpers/testDb.js';

const app = createApp();

describe('Reports API', () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  it('computes Daily report stats rounded to 1 decimal and lists readings in chronological slot order', async () => {
    const { agent } = await createAuthenticatedAgent(app);
    const date = '2026-10-15';

    // Insert intentionally out of chronological order
    await agent.post('/api/readings').send({
      readingDate: date,
      timeSlot: 'AFTER_DINNER',
      glucoseValue: 130,
    });
    await agent.post('/api/readings').send({
      readingDate: date,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 100,
    });
    await agent.post('/api/readings').send({
      readingDate: date,
      timeSlot: 'AFTER_LUNCH',
      glucoseValue: 160,
    });
    await agent.post('/api/readings').send({
      readingDate: date,
      timeSlot: 'AFTER_BREAKFAST',
      glucoseValue: 145,
    });

    const res = await agent.get(`/api/reports/daily?date=${date}`);
    expect(res.status).toBe(200);
    expect(res.body.type).toBe('daily');
    expect(res.body.stats).toEqual({
      count: 4,
      highest: 160,
      lowest: 100,
      average: 133.8,
    });
    expect(res.body.readings.map((r) => r.timeSlot)).toEqual([
      'MORNING_FASTING',
      'AFTER_BREAKFAST',
      'AFTER_LUNCH',
      'AFTER_DINNER',
    ]);
  });

  it('computes Month-to-Date inclusively from 1st through selected date and excludes later dates', async () => {
    const { agent } = await createAuthenticatedAgent(app);

    await agent.post('/api/readings').send({
      readingDate: '2026-09-30',
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 250,
    });
    await agent.post('/api/readings').send({
      readingDate: '2026-10-01',
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 100,
    });
    await agent.post('/api/readings').send({
      readingDate: '2026-10-15',
      timeSlot: 'AFTER_LUNCH',
      glucoseValue: 150,
    });
    await agent.post('/api/readings').send({
      readingDate: '2026-10-16',
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 300,
    });

    const res = await agent.get('/api/reports/month-to-date?date=2026-10-15');
    expect(res.status).toBe(200);
    expect(res.body.startDate).toBe('2026-10-01');
    expect(res.body.endDate).toBe('2026-10-15');
    expect(res.body.stats).toEqual({
      count: 2,
      highest: 150,
      lowest: 100,
      average: 125,
    });
    expect(res.body.dailySeries).toHaveLength(15);
    // Days with no readings carry null, never 0
    const oct2 = res.body.dailySeries.find((d) => d.date === '2026-10-02');
    expect(oct2).toMatchObject({ average: null, highest: null, lowest: null, count: 0 });
  });

  it('computes Previous-Month report accurately including January-to-December year rollover and user isolation', async () => {
    const userA = await createAuthenticatedAgent(app, { email: 'a@sweety.app' });
    const userB = await createAuthenticatedAgent(app, { email: 'b@sweety.app' });

    await userA.agent.post('/api/readings').send({
      readingDate: '2025-12-01',
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 95,
    });
    await userA.agent.post('/api/readings').send({
      readingDate: '2025-12-31',
      timeSlot: 'AFTER_DINNER',
      glucoseValue: 140,
    });
    await userA.agent.post('/api/readings').send({
      readingDate: '2026-01-05',
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 220,
    });
    // Another user's December reading must not leak into User A's report
    await userB.agent.post('/api/readings').send({
      readingDate: '2025-12-15',
      timeSlot: 'AFTER_LUNCH',
      glucoseValue: 500,
    });

    const res = await userA.agent.get('/api/reports/monthly?date=2026-01-10');
    expect(res.status).toBe(200);
    expect(res.body.startDate).toBe('2025-12-01');
    expect(res.body.endDate).toBe('2025-12-31');
    expect(res.body.stats).toEqual({
      count: 2,
      highest: 140,
      lowest: 95,
      average: 117.5,
    });
    expect(res.body.dailySeries).toHaveLength(31);
  });

  it('returns clean empty state with count 0 and null stats when no readings exist', async () => {
    const { agent } = await createAuthenticatedAgent(app);

    const res = await agent.get('/api/reports/daily?date=2025-05-01');
    expect(res.status).toBe(200);
    expect(res.body.stats).toEqual({
      count: 0,
      highest: null,
      lowest: null,
      average: null,
    });
    expect(res.body.readings).toEqual([]);
  });

  it('calculates report averages across individual readings rather than averaging daily averages', async () => {
    const { agent } = await createAuthenticatedAgent(app);

    // Day 1: four readings of 100 mg/dl -> daily average = 100
    for (const slot of [
      'MORNING_FASTING',
      'AFTER_BREAKFAST',
      'AFTER_LUNCH',
      'AFTER_DINNER',
    ]) {
      await agent.post('/api/readings').send({
        readingDate: '2026-10-01',
        timeSlot: slot,
        glucoseValue: 100,
      });
    }

    // Day 2: one reading of 200 mg/dl -> daily average = 200
    await agent.post('/api/readings').send({
      readingDate: '2026-10-02',
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 200,
    });

    // True individual average = (400 + 200) / 5 = 120.0 (NOT (100 + 200) / 2 = 150.0)
    const res = await agent.get('/api/reports/month-to-date?date=2026-10-03');
    expect(res.status).toBe(200);
    expect(res.body.stats).toEqual({
      count: 5,
      highest: 200,
      lowest: 100,
      average: 120,
    });

    // Missing day 2026-10-03 must remain null, never 0
    const missingDay = res.body.dailySeries.find((d) => d.date === '2026-10-03');
    expect(missingDay).toEqual({
      date: '2026-10-03',
      average: null,
      highest: null,
      lowest: null,
      count: 0,
      slots: {
        MORNING_FASTING: null,
        AFTER_BREAKFAST: null,
        AFTER_LUNCH: null,
        AFTER_DINNER: null,
      },
    });
  });

  it('handles leap-year February (29 days) vs non-leap February (28 days) in previous-month reports', async () => {
    const { agent } = await createAuthenticatedAgent(app);

    await agent.post('/api/readings').send({
      readingDate: '2024-02-29',
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 118,
    });
    await agent.post('/api/readings').send({
      readingDate: '2025-02-28',
      timeSlot: 'AFTER_DINNER',
      glucoseValue: 134,
    });

    const leapRes = await agent.get('/api/reports/monthly?date=2024-03-10');
    expect(leapRes.status).toBe(200);
    expect(leapRes.body.startDate).toBe('2024-02-01');
    expect(leapRes.body.endDate).toBe('2024-02-29');
    expect(leapRes.body.dailySeries).toHaveLength(29);
    expect(leapRes.body.stats.average).toBe(118);

    const nonLeapRes = await agent.get('/api/reports/monthly?date=2025-03-10');
    expect(nonLeapRes.status).toBe(200);
    expect(nonLeapRes.body.startDate).toBe('2025-02-01');
    expect(nonLeapRes.body.endDate).toBe('2025-02-28');
    expect(nonLeapRes.body.dailySeries).toHaveLength(28);
    expect(nonLeapRes.body.stats.average).toBe(134);
  });
});
