import { env } from '../../config/env.js';
import { getRedisClient } from '../../config/redis.js';

const CACHE_PREFIX = 'sweety:report:v1';

let overrideClient = null;

export function setReportCacheClient(client) {
  overrideClient = client;
}

export function resetReportCacheClient() {
  overrideClient = null;
}

function getActiveCacheClient() {
  if (overrideClient !== null) {
    return overrideClient;
  }
  return getRedisClient();
}

export function buildReportCacheKey(userId, type, date) {
  return `${CACHE_PREFIX}:${userId}:${type}:${date}`;
}

export function buildUserKeyIndexKey(userId) {
  return `${CACHE_PREFIX}:keys:${userId}`;
}

async function ensureConnected(client) {
  if (client && client.status === 'wait' && typeof client.connect === 'function') {
    await client.connect();
  }
}

export async function getCachedReport(userId, type, date) {
  const client = getActiveCacheClient();
  if (!client) {
    return { status: 'BYPASS', data: null };
  }

  const key = buildReportCacheKey(userId, type, date);
  try {
    await ensureConnected(client);
    const raw = await client.get(key);
    if (!raw) {
      return { status: 'MISS', data: null };
    }
    return { status: 'HIT', data: JSON.parse(raw) };
  } catch {
    return { status: 'BYPASS', data: null };
  }
}

export async function setCachedReport(
  userId,
  type,
  date,
  payload,
  ttlSeconds = env.REPORT_CACHE_TTL_SECONDS
) {
  const client = getActiveCacheClient();
  if (!client) {
    return false;
  }

  const key = buildReportCacheKey(userId, type, date);
  const indexKey = buildUserKeyIndexKey(userId);
  try {
    await ensureConnected(client);
    await client.set(key, JSON.stringify(payload), 'EX', ttlSeconds);
    await client.sadd(indexKey, key);
    await client.expire(indexKey, ttlSeconds + 60);
    return true;
  } catch {
    return false;
  }
}

export async function invalidateUserReportCache(userId) {
  const client = getActiveCacheClient();
  if (!client) {
    return 0;
  }

  const indexKey = buildUserKeyIndexKey(userId);
  try {
    await ensureConnected(client);
    const keys = await client.smembers(indexKey);
    const toDelete = Array.isArray(keys) && keys.length > 0 ? [...keys, indexKey] : [indexKey];
    await client.del(...toDelete);
    return Array.isArray(keys) ? keys.length : 0;
  } catch {
    return 0;
  }
}
