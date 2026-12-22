import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import {
  buildReportCacheKey,
  getCachedReport,
  invalidateUserReportCache,
  resetReportCacheClient,
  setCachedReport,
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
    async incr(key) {
      const next = (Number(strings.get(key)) || 0) + 1;
      strings.set(key, String(next));
      return next;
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

  it('normalizes previous-month cache keys so different reference dates in the same month reuse the cached report', async () => {
    const mockRedis = createInMemoryRedisMock();
    setReportCacheClient(mockRedis);

    const { agent, user } = await createAuthenticatedAgent(app, { email: 'norm@sweety.app' });

    const keyEarlyOct = buildReportCacheKey(user.id, 'monthly', '2026-10-05', 0);
    const keyLateOct = buildReportCacheKey(user.id, 'monthly', '2026-10-28', 0);
    expect(keyEarlyOct).toBe(keyLateOct);
    expect(keyEarlyOct).toContain(`${user.id}:v0:monthly:2026-09-01:2026-09-30`);

    await agent.post('/api/readings').send({
      readingDate: '2026-09-18',
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 116,
    });

    const first = await agent.get('/api/reports/monthly?date=2026-10-05');
    expect(first.status).toBe(200);
    expect(first.headers['x-cache']).toBe('MISS');
    expect(first.body.stats.average).toBe(116);

    const secondDifferentRefDate = await agent.get('/api/reports/monthly?date=2026-10-28');
    expect(secondDifferentRefDate.status).toBe(200);
    expect(secondDifferentRefDate.headers['x-cache']).toBe('HIT');
    expect(secondDifferentRefDate.body.stats.average).toBe(116);
  });

  it('invalidates both old and new date reports when moving a reading across dates', async () => {
    const mockRedis = createInMemoryRedisMock();
    setReportCacheClient(mockRedis);

    const { agent } = await createAuthenticatedAgent(app, { email: 'move@sweety.app' });

    const created = await agent.post('/api/readings').send({
      readingDate: '2026-09-20',
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 110,
    });
    const readingId = created.body.reading.id;

    // Warm both old date (2026-09-20) and target date (2026-10-15) daily + previous-month caches
    expect((await agent.get('/api/reports/daily?date=2026-09-20')).headers['x-cache']).toBe('MISS');
    expect((await agent.get('/api/reports/daily?date=2026-09-20')).headers['x-cache']).toBe('HIT');
    expect((await agent.get('/api/reports/daily?date=2026-10-15')).headers['x-cache']).toBe('MISS');
    expect((await agent.get('/api/reports/daily?date=2026-10-15')).headers['x-cache']).toBe('HIT');
    expect((await agent.get('/api/reports/monthly?date=2026-10-15')).headers['x-cache']).toBe('MISS');
    expect((await agent.get('/api/reports/monthly?date=2026-10-15')).headers['x-cache']).toBe('HIT');

    // Move reading from 2026-09-20 -> 2026-10-15
    const moved = await agent.patch(`/api/readings/${readingId}`).send({
      readingDate: '2026-10-15',
    });
    expect(moved.status).toBe(200);

    const oldDay = await agent.get('/api/reports/daily?date=2026-09-20');
    expect(oldDay.headers['x-cache']).toBe('MISS');
    expect(oldDay.body.stats.count).toBe(0);

    const newDay = await agent.get('/api/reports/daily?date=2026-10-15');
    expect(newDay.headers['x-cache']).toBe('MISS');
    expect(newDay.body.stats.count).toBe(1);
    expect(newDay.body.stats.average).toBe(110);

    const prevMonth = await agent.get('/api/reports/monthly?date=2026-10-15');
    expect(prevMonth.headers['x-cache']).toBe('MISS');
    expect(prevMonth.body.stats.count).toBe(0);
  });

  it('prevents stale in-flight report requests from repopulating invalidated cache entries', async () => {
    const mockRedis = createInMemoryRedisMock();
    setReportCacheClient(mockRedis);

    const { agent, user } = await createAuthenticatedAgent(app, { email: 'race@sweety.app' });

    // 1. Slow report request starts before mutation and snapshots version v0
    const inflightLookup = await getCachedReport(user.id, 'daily', '2026-10-15');
    expect(inflightLookup.status).toBe('MISS');

    // 2. User creates a new reading while the report query is still running -> bumps version
    const created = await agent.post('/api/readings').send({
      readingDate: '2026-10-15',
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 142,
    });
    expect(created.status).toBe(201);

    // 3. Stale in-flight query finishes late and attempts to write its stale empty payload
    const wroteStale = await setCachedReport(
      user.id,
      'daily',
      '2026-10-15',
      {
        type: 'daily',
        startDate: '2026-10-15',
        endDate: '2026-10-15',
        stats: { count: 0, highest: null, lowest: null, average: null },
        readings: [],
      },
      { snapshot: inflightLookup.snapshot }
    );
    expect(wroteStale).toBe(false);

    // 4. Subsequent report request must NOT receive stale empty data
    const fresh = await agent.get('/api/reports/daily?date=2026-10-15');
    expect(fresh.status).toBe(200);
    expect(fresh.headers['x-cache']).toBe('MISS');
    expect(fresh.body.stats.count).toBe(1);
    expect(fresh.body.stats.average).toBe(142);

    // Also verify explicit invalidateUserReportCache prevents late writes
    const secondLookup = await getCachedReport(user.id, 'daily', '2026-10-16');
    await invalidateUserReportCache(user.id);
    const secondWrite = await setCachedReport(
      user.id,
      'daily',
      '2026-10-16',
      { stats: { count: 0 } },
      { snapshot: secondLookup.snapshot }
    );
    expect(secondWrite).toBe(false);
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
