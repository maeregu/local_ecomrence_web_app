/**
 * Error taxonomy for enterprise API responses.
 *
 * OPERATIONAL — expected infra failure (DB down, provider timeout) — often retryable
 * BUSINESS   — domain rule violation (insufficient stock, COD not allowed)
 * VALIDATION — bad input
 * AUTH       — authentication / authorization
 * UNEXPECTED — bugs / unhandled exceptions — never expose internals
 */

export const ErrorCode = {
  VALIDATION: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  BUSINESS: 'BUSINESS_RULE',
  OPERATIONAL: 'OPERATIONAL',
  PROVIDER: 'PROVIDER_ERROR',
  RETRYABLE: 'RETRYABLE',
  INTERNAL: 'INTERNAL_ERROR'
};

export class AppError extends Error {
  constructor(status, message, {
    code = ErrorCode.BUSINESS,
    retryable = false,
    details = null,
    expose = true
  } = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.retryable = retryable;
    this.details = details;
    this.expose = expose;
  }
}

/** Backward-compatible HttpError alias used across the codebase */
export class HttpError extends AppError {
  constructor(status, message, opts = {}) {
    const code = status === 401 ? ErrorCode.UNAUTHORIZED
      : status === 403 ? ErrorCode.FORBIDDEN
      : status === 404 ? ErrorCode.NOT_FOUND
      : status === 409 ? ErrorCode.CONFLICT
      : status === 422 ? ErrorCode.VALIDATION
      : status === 429 ? ErrorCode.RATE_LIMITED
      : status >= 500 ? ErrorCode.OPERATIONAL
      : ErrorCode.BUSINESS;
    super(status, message, { code, ...opts });
    this.name = 'HttpError';
  }
}

export function isRetryableError(err) {
  if (err?.retryable) return true;
  if (err?.code === 'ECONNRESET' || err?.code === 'ETIMEDOUT' || err?.code === '57P03') return true;
  return false;
}

export function toErrorResponse(err, { requestId } = {}) {
  const status = err.status || err.statusCode || 500;
  const isApp = err instanceof AppError || err.name === 'HttpError';
  const expose = isApp ? (err.expose !== false) : false;
  const message = status >= 500 && !expose ? 'Something went wrong' : (err.message || 'Something went wrong');

  return {
    status,
    body: {
      error: message,
      code: err.code || (status >= 500 ? ErrorCode.INTERNAL : ErrorCode.BUSINESS),
      retryable: Boolean(err.retryable || isRetryableError(err)),
      requestId: requestId || undefined,
      ...(err.details && expose ? { details: err.details } : {})
    }
  };
}
