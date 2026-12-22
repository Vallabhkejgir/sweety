import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';
import { env } from '../config/env.js';

function formatZodError(err) {
  const fieldErrors = {};
  let primaryMessage = 'Invalid request input.';

  for (const issue of err.issues) {
    const field = issue.path.length > 0 ? String(issue.path[0]) : '_form';
    if (!fieldErrors[field]) {
      fieldErrors[field] = issue.message;
    }
    if (primaryMessage === 'Invalid request input.') {
      primaryMessage = issue.message;
    }
  }

  return { primaryMessage, fieldErrors };
}

export function sanitizeLogMessage(raw) {
  return String(raw || '')
    .replace(
      /((?:redis|rediss|postgres|postgresql):\/\/[^:\s/]*:)([^@\s]+)(@)/gi,
      '$1[REDACTED]$3'
    )
    .replace(/(password|secret|token)\s*[:=]\s*\S+/gi, '$1=[REDACTED]');
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    const body = {
      error: {
        code: err.code,
        message: err.message,
      },
    };
    if (err.fieldErrors) {
      body.error.fieldErrors = err.fieldErrors;
    }
    return res.status(err.statusCode).json(body);
  }

  if (err instanceof ZodError) {
    const { primaryMessage, fieldErrors } = formatZodError(err);
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: primaryMessage,
        fieldErrors,
      },
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body.',
      },
    });
  }

  // Fallback mapping for PostgreSQL error codes
  if (err && typeof err.code === 'string') {
    if (err.code === '22P02') {
      return res.status(400).json({
        error: {
          code: 'INVALID_IDENTIFIER',
          message: 'Invalid identifier or value format.',
        },
      });
    }
    if (err.code === '23505') {
      return res.status(409).json({
        error: {
          code: 'CONFLICT',
          message: 'A conflicting record already exists.',
        },
      });
    }
    if (err.code === '23514') {
      return res.status(400).json({
        error: {
          code: 'CONSTRAINT_VIOLATION',
          message: 'Input violates database validation rules.',
        },
      });
    }
  }

  if (!env.isTest) {
    console.error('[Sweety API Error]', sanitizeLogMessage(err?.message || 'Unexpected error'));
  }

  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
    },
  });
}
