import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function extractOrigin(headerValue) {
  if (!headerValue) return null;
  try {
    return new URL(headerValue).origin;
  } catch {
    return null;
  }
}

export function originCheck(req, _res, next) {
  if (env.isTest || !MUTATING_METHODS.has(req.method)) {
    return next();
  }

  const originHeader = req.get('origin');
  const refererHeader = req.get('referer');
  const requestOrigin = extractOrigin(originHeader) || extractOrigin(refererHeader);

  // Non-browser clients (curl/health tools) omit Origin/Referer.
  if (!requestOrigin) {
    return next();
  }

  const allowedOrigins = new Set([env.CLIENT_ORIGIN]);
  const host = req.get('host');
  if (host) {
    allowedOrigins.add(`${req.protocol}://${host}`);
  }

  if (!allowedOrigins.has(requestOrigin)) {
    return next(new AppError(403, 'FORBIDDEN_ORIGIN', 'Cross-origin request blocked.'));
  }

  return next();
}
