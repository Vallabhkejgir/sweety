import { env } from '../../config/env.js';
import { getRedisClient } from '../../config/redis.js';
import { getMonthToDateRange, getPreviousMonthRange } from '../../utils/date.js';

const CACHE_PREFIX = 'sweety:report:v2';
const VERSION_TTL_SECONDS = 86_400;

let overrideClient = null;
const localGenerations = new Map();

function getLocalGeneration(userId) {
  return localGenerations.get(userId) || 0;
}

function bumpLocalGeneration(userId) {
  const next = getLocalGeneration(userId) + 1;
  localGenerations.set(userId, next);
  return next;
}

export function setReportCacheClient(client) {
  overrideClient = client;
}

export function resetReportCacheClient() {
  overrideClient = null;
  localGenerations.clear();
}

function getActiveCacheClient() {
  if (overrideClient !== null) {
    return overrideClient;
  }
  return getRedisClient();
}

export function normalizeReportRange(type, date) {
  if (type === 'daily') {
    return {
      startDate: date,
      endDate: date,
      rangeKey: `${date}:${date}`,
    };
  }
  if (type === 'month-to-date') {
    const { startDate, endDate } = getMonthToDateRange(date);
    return {
      startDate,
      endDate,
      rangeKey: `${startDate}:${endDate}`,
    };
  }
  if (type === 'monthly') {
    const { startDate, endDate } = getPreviousMonthRange(date);
    return {
      startDate,
      endDate,
      rangeKey: `${startDate}:${endDate}`,
    };
  }
  return {
    startDate: date,
    endDate: date,
    rangeKey: `${date}:${date}`,
  };
}

export function buildUserVersionKey(userId) {
  return `${CACHE_PREFIX}:ver:${userId}`;
}

export function buildUserKeyIndexKey(userId) {
  return `${CACHE_PREFIX}:keys:${userId}`;
}

export function buildReportCacheKey(userId, type, date, version = 0) {
  const { rangeKey } = normalizeReportRange(type, date);
  return `${CACHE_PREFIX}:${userId}:v${version}:${type}:${rangeKey}`;
}

async function ensureConnected(client) {
  if (client && client.status === 'wait' && typeof client.connect === 'function') {
    await client.connect();
  }
}

async function readRedisVersion(client, userId) {
  const raw = await client.get(buildUserVersionKey(userId));
  if (raw === null || raw === undefined) return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function incrementRedisVersion(client, userId) {
  const versionKey = buildUserVersionKey(userId);
  let nextVersion;
  if (typeof client.incr === 'function') {
    nextVersion = await client.incr(versionKey);
  } else {
    nextVersion = (await readRedisVersion(client, userId)) + 1;
    await client.set(versionKey, String(nextVersion), 'EX', VERSION_TTL_SECONDS);
  }
  if (typeof client.expire === 'function') {
    await client.expire(versionKey, VERSION_TTL_SECONDS);
  }
  return nextVersion;
}

export async function getCachedReport(userId, type, date) {
  const client = getActiveCacheClient();
  if (!client) {
    return { status: 'BYPASS', data: null, snapshot: null };
  }

  const localGen = getLocalGeneration(userId);

  try {
    await ensureConnected(client);
    const redisVersion = await readRedisVersion(client, userId);
    const key = buildReportCacheKey(userId, type, date, redisVersion);
    const raw = await client.get(key);
    const snapshot = { localGen, redisVersion };

    if (!raw) {
      return { status: 'MISS', data: null, key, snapshot };
    }
    return { status: 'HIT', data: JSON.parse(raw), key, snapshot };
  } catch {
    return { status: 'BYPASS', data: null, snapshot: null };
  }
}

export async function setCachedReport(userId, type, date, payload, optionsOrTtl) {
  const client = getActiveCacheClient();
  if (!client) {
    return false;
  }

  const opts =
    typeof optionsOrTtl === 'number'
      ? { ttlSeconds: optionsOrTtl, snapshot: null }
      : optionsOrTtl || {};
  const ttlSeconds = opts.ttlSeconds ?? env.REPORT_CACHE_TTL_SECONDS;
  const snapshot = opts.snapshot ?? null;

  if (snapshot && getLocalGeneration(userId) !== snapshot.localGen) {
    return false;
  }

  const indexKey = buildUserKeyIndexKey(userId);
  try {
    await ensureConnected(client);
    const currentRedisVersion = await readRedisVersion(client, userId);
    if (snapshot && currentRedisVersion !== snapshot.redisVersion) {
      return false;
    }

    const key = buildReportCacheKey(userId, type, date, currentRedisVersion);
    await client.set(key, JSON.stringify(payload), 'EX', ttlSeconds);
    await client.sadd(indexKey, key);
    await client.expire(indexKey, ttlSeconds + 60);
    return true;
  } catch {
    return false;
  }
}

export async function invalidateUserReportCache(userId) {
  bumpLocalGeneration(userId);

  const client = getActiveCacheClient();
  if (!client) {
    return 0;
  }

  const indexKey = buildUserKeyIndexKey(userId);
  try {
    await ensureConnected(client);
    await incrementRedisVersion(client, userId);
    const keys = await client.smembers(indexKey);
    const toDelete = Array.isArray(keys) && keys.length > 0 ? [...keys, indexKey] : [indexKey];
    await client.del(...toDelete);
    return Array.isArray(keys) ? keys.length : 0;
  } catch {
    return 0;
  }
}
