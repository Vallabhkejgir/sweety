import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import {
  resetReportCacheClient,
  setReportCacheClient,
} from '../src/modules/reports/reports.cache.js';
import { createAuthenticatedAgent } from './helpers/authHelper.js';
import { resetTestDb } from './helpers/testDb.js';

function createInMemoryRedisMock() {
  const strings = new Map();
  const sets = new Map();

  return {
    status: 'ready',
    strings,
    sets,
    async get(key) {
      return strings.has(key) ? strings.get(key) : null;
    },
    async set(key, value) {
      strings.set(key, value);
      return 'OK';
    },
    async sadd(setKey, member) {
      if (!sets.has(setKey)) sets.set(setKey, new Set());
      sets.get(setKey).add(member);
      return 1;
    },
    async expire() {
      return 1;
    },
    async smembers(setKey) {
      return sets.has(setKey) ? Array.from(sets.get(setKey)) : [];
    },
    async del(...keys) {
      let count = 0;
      for (const k of keys) {
        if (strings.delete(k)) count += 1;
        if (sets.delete(k)) count += 1;
      }
      return count;
    },
  };
}

const app = createApp();

describe('Redis Report Caching & Invalidation', () => {
  beforeEach(async () => {
    await resetTestDb();
    resetReportCacheClient();
  });

  afterEach(() => {
    resetReportCacheClient();
  });

  it('caches daily, month-to-date, and monthly reports and invalidates on reading create, update, and delete', async () => {
    const mockRedis = createInMemoryRedisMock();
    setReportCacheClient(mockRedis);

    const userA = await createAuthenticatedAgent(app, { email: 'cache-a@sweety.app' });
    const userB = await createAuthenticatedAgent(app, { email: 'cache-b@sweety.app' });

    const createdRes = await userA.agent.post('/api/readings').send({
      readingDate: '2026-10-15',
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 100,
    });
    expect(createdRes.status).toBe(201);
    const readingId = createdRes.body.reading.id;

    await userA.agent.post('/api/readings').send({
      readingDate: '2026-09-12',
      timeSlot: 'AFTER_LUNCH',
      glucoseValue: 140,
    });
    await userB.agent.post('/api/readings').send({
      readingDate: '2026-10-15',
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 112,
    });

    // First requests are cache MISS
    const dailyMiss = await userA.agent.get('/api/reports/daily?date=2026-10-15');
    expect(dailyMiss.status).toBe(200);
    expect(dailyMiss.headers['x-cache']).toBe('MISS');
    expect(dailyMiss.body.stats.average).toBe(100);

    const mtdMiss = await userA.agent.get('/api/reports/month-to-date?date=2026-10-15');
    expect(mtdMiss.status).toBe(200);
    expect(mtdMiss.headers['x-cache']).toBe('MISS');

    const monthlyMiss = await userA.agent.get('/api/reports/monthly?date=2026-10-15');
    expect(monthlyMiss.status).toBe(200);
    expect(monthlyMiss.headers['x-cache']).toBe('MISS');
    expect(monthlyMiss.body.stats.average).toBe(140);

    // Populate User B cache too
    const userBMiss = await userB.agent.get('/api/reports/daily?date=2026-10-15');
    expect(userBMiss.headers['x-cache']).toBe('MISS');

    // Second requests are cache HIT
    const dailyHit = await userA.agent.get('/api/reports/daily?date=2026-10-15');
    expect(dailyHit.headers['x-cache']).toBe('HIT');
    expect(dailyHit.body.stats.average).toBe(100);

    const mtdHit = await userA.agent.get('/api/reports/month-to-date?date=2026-10-15');
    expect(mtdHit.headers['x-cache']).toBe('HIT');

    const monthlyHit = await userA.agent.get('/api/reports/monthly?date=2026-10-15');
    expect(monthlyHit.headers['x-cache']).toBe('HIT');

    // CREATE reading invalidates User A's cached reports without evicting User B's cache
    const secondCreate = await userA.agent.post('/api/readings').send({
      readingDate: '2026-10-15',
      timeSlot: 'AFTER_LUNCH',
      glucoseValue: 150,
    });
    expect(secondCreate.status).toBe(201);

    const afterCreate = await userA.agent.get('/api/reports/daily?date=2026-10-15');
    expect(afterCreate.headers['x-cache']).toBe('MISS');
    expect(afterCreate.body.stats.average).toBe(125);

    const userBStillHit = await userB.agent.get('/api/reports/daily?date=2026-10-15');
    expect(userBStillHit.headers['x-cache']).toBe('HIT');

    // Re-verify HIT then UPDATE reading -> cache cleared
    const hitBeforePatch = await userA.agent.get('/api/reports/daily?date=2026-10-15');
    expect(hitBeforePatch.headers['x-cache']).toBe('HIT');

    const patchRes = await userA.agent
      .patch(`/api/readings/${readingId}`)
      .send({ glucoseValue: 110 });
    expect(patchRes.status).toBe(200);

    const afterPatch = await userA.agent.get('/api/reports/daily?date=2026-10-15');
    expect(afterPatch.headers['x-cache']).toBe('MISS');
    expect(afterPatch.body.stats.average).toBe(130);

    // Re-verify HIT then DELETE reading -> cache cleared
    const hitBeforeDelete = await userA.agent.get('/api/reports/daily?date=2026-10-15');
    expect(hitBeforeDelete.headers['x-cache']).toBe('HIT');

    const deleteRes = await userA.agent.delete(`/api/readings/${readingId}`);
    expect(deleteRes.status).toBe(204);

    const afterDelete = await userA.agent.get('/api/reports/daily?date=2026-10-15');
    expect(afterDelete.headers['x-cache']).toBe('MISS');
    expect(afterDelete.body.stats.count).toBe(1);
    expect(afterDelete.body.stats.average).toBe(150);
  });

  it('degrades gracefully with X-Cache: BYPASS when Redis errors occur', async () => {
    setReportCacheClient({
      status: 'ready',
      async get() {
        throw new Error('Redis connection refused');
      },
      async set() {
        throw new Error('Redis connection refused');
      },
      async smembers() {
        throw new Error('Redis connection refused');
      },
      async del() {
        throw new Error('Redis connection refused');
      },
    });

    const { agent } = await createAuthenticatedAgent(app, { email: 'fallback@sweety.app' });
    await agent.post('/api/readings').send({
      readingDate: '2026-10-15',
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 108,
    });

    const res = await agent.get('/api/reports/daily?date=2026-10-15');
    expect(res.status).toBe(200);
    expect(res.headers['x-cache']).toBe('BYPASS');
    expect(res.body.stats.average).toBe(108);
  });

  it('reports redis status in GET /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'ok',
      db: 'connected',
    });
    expect(['disabled', 'connected', 'unavailable']).toContain(res.body.redis);
  });
});
