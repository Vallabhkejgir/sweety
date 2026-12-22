import Redis from 'ioredis';
import { env } from './env.js';

let redisClient = null;
let lastErrorLoggedAt = 0;

function redactSensitiveText(raw) {
  return String(raw || '').replace(
    /((?:redis|rediss|postgres|postgresql):\/\/[^:\s/]*:)([^@\s]+)(@)/gi,
    '$1[REDACTED]$3'
  );
}

function logRedisWarning(context, err) {
  if (env.isTest) return;
  const now = Date.now();
  if (now - lastErrorLoggedAt > 15_000) {
    lastErrorLoggedAt = now;
    console.warn(`[Redis:${context}] ${redactSensitiveText(err?.message || err)}`);
  }
}

export function isRedisConfigured() {
  return Boolean(env.REDIS_URL && env.REDIS_URL.trim().length > 0);
}

export function getRedisClient() {
  if (!isRedisConfigured()) {
    return null;
  }

  if (!redisClient) {
    redisClient = new Redis(env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 2000,
      retryStrategy(times) {
        if (times > 5) return null;
        return Math.min(times * 250, 2000);
      },
    });

    redisClient.on('error', (err) => {
      logRedisWarning('cache', err);
    });
  }

  return redisClient;
}

export function createBullMqConnection() {
  if (!isRedisConfigured()) {
    return null;
  }

  const connection = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    connectTimeout: 5000,
  });

  connection.on('error', (err) => {
    logRedisWarning('bullmq', err);
  });

  return connection;
}

export async function checkRedisHealth() {
  if (!isRedisConfigured()) {
    return 'disabled';
  }

  const client = getRedisClient();
  if (!client) {
    return 'disabled';
  }

  try {
    if (client.status === 'wait') {
      await client.connect();
    }
    const pong = await client.ping();
    return pong === 'PONG' ? 'connected' : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

export async function closeRedisClient() {
  if (!redisClient) return;
  const client = redisClient;
  redisClient = null;
  try {
    if (client.status === 'ready' || client.status === 'connecting') {
      await client.quit();
    } else {
      client.disconnect();
    }
  } catch {
    client.disconnect();
  }
}
