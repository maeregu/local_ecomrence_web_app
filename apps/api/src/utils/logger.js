import { randomUUID } from 'node:crypto';

const LEVELS = { error: 0, warn: 1, info: 2, http: 3, debug: 4 };
const currentLevel = LEVELS[process.env.LOG_LEVEL || 'info'] ?? LEVELS.info;

function redact(value) {
  if (value == null) return value;
  if (typeof value !== 'object') return value;
  const sensitive = new Set([
    'password', 'password_hash', 'token', 'authorization', 'secret',
    'apiKey', 'api_key', 'appKey', 'card', 'cvv', 'pan', 'code_hash'
  ]);
  if (Array.isArray(value)) return value.map(redact);
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (sensitive.has(k.toLowerCase()) || /secret|password|token|authorization/i.test(k)) {
      out[k] = '[REDACTED]';
    } else if (v && typeof v === 'object') {
      out[k] = redact(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function write(level, message, meta = {}) {
  if ((LEVELS[level] ?? 99) > currentLevel) return;
  const entry = {
    ts: new Date().toISOString(),
    level,
    msg: message,
    service: 'mekelle-market-api',
    ...redact(meta)
  };
  const line = JSON.stringify(entry);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = {
  error: (msg, meta) => write('error', msg, meta),
  warn: (msg, meta) => write('warn', msg, meta),
  info: (msg, meta) => write('info', msg, meta),
  http: (msg, meta) => write('http', msg, meta),
  debug: (msg, meta) => write('debug', msg, meta),
  child(bindings) {
    return {
      error: (msg, meta) => write('error', msg, { ...bindings, ...meta }),
      warn: (msg, meta) => write('warn', msg, { ...bindings, ...meta }),
      info: (msg, meta) => write('info', msg, { ...bindings, ...meta }),
      http: (msg, meta) => write('http', msg, { ...bindings, ...meta }),
      debug: (msg, meta) => write('debug', msg, { ...bindings, ...meta })
    };
  }
};

export function createRequestId() {
  return randomUUID();
}

export function requestLoggingMiddleware(req, res, next) {
  const requestId = req.headers['x-request-id'] || createRequestId();
  const correlationId = req.headers['x-correlation-id'] || requestId;
  const traceId = req.headers['x-trace-id'] || createRequestId();
  req.requestId = requestId;
  req.correlationId = correlationId;
  req.traceId = traceId;
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('X-Correlation-Id', correlationId);

  const start = Date.now();
  res.on('finish', () => {
    logger.http('request', {
      requestId,
      correlationId,
      traceId,
      method: req.method,
      path: req.originalUrl?.split('?')[0],
      status: res.statusCode,
      latencyMs: Date.now() - start,
      userId: req.user?.id,
      role: req.user?.role,
      ip: req.ip
    });
  });
  next();
}
