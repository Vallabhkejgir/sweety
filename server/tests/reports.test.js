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
});
