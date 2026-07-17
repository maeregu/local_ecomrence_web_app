import './config/loadEnv.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { mkdir } from 'node:fs/promises';
import { loadEnvConfig } from './config/env.js';
import { logger, requestLoggingMiddleware } from './utils/logger.js';
import { toErrorResponse } from './utils/errors.js';
import { metricsMiddleware, getInMemoryMetrics } from './middleware/metrics.js';
import { getLiveness, getReadiness, getMetricsSnapshot, markWorkerRun } from './services/healthService.js';
import { toPrometheusText } from './utils/prometheus.js';
import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import cartRoutes from './routes/cart.js';
import orderRoutes from './routes/orders.js';
import vendorRoutes from './routes/vendors.js';
import adminRoutes from './routes/admin.js';
import reviewRoutes from './routes/reviews.js';
import wishlistRoutes from './routes/wishlist.js';
import customerRoutes from './routes/customer.js';
import vendorPortalRoutes from './routes/vendorPortal.js';
import marketplaceRoutes from './routes/marketplace.js';
import notificationRoutes from './routes/notifications.js';
import paymentRoutes from './routes/payments.js';
import webhookRoutes from './routes/webhooks.js';
import { runNotificationWorkers } from './services/notificationService.js';
import { runPaymentWorkers } from './services/paymentService.js';
import { pool } from './db/index.js';

const config = loadEnvConfig();

await mkdir(process.env.UPLOAD_DIR || 'uploads', { recursive: true });

const app = express();
if (config.trustProxy) app.set('trust proxy', 1);

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: config.isProduction ? undefined : false
}));
app.use(cors({ origin: config.corsOrigin }));
app.use(express.json({ limit: '100kb' }));
app.use(requestLoggingMiddleware);
app.use(metricsMiddleware);
app.use('/uploads', express.static('uploads', {
  setHeaders(res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
  }
}));
app.use(rateLimit({
  windowMs: 60_000,
  limit: config.isProduction ? 100 : 200,
  standardHeaders: true,
  legacyHeaders: false
}));

app.get('/health', async (_req, res) => {
  res.json(await getLiveness());
});

app.get('/health/live', async (_req, res) => {
  res.json(await getLiveness());
});

app.get('/health/ready', async (_req, res) => {
  const readiness = await getReadiness();
  res.status(readiness.ready ? 200 : 503).json(readiness);
});

app.get('/metrics', async (req, res) => {
  const [snapshot, readiness, http] = await Promise.all([
    getMetricsSnapshot(),
    getReadiness(),
    Promise.resolve(getInMemoryMetrics())
  ]);
  if ((req.headers.accept || '').includes('text/plain') || req.query.format === 'prometheus') {
    res.type('text/plain').send(toPrometheusText({ readiness, http, snapshot }));
    return;
  }
  res.json({ data: { ...snapshot, http, ready: readiness.ready } });
});

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/vendors', vendorRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', reviewRoutes);
app.use('/api/wishlist', wishlistRoutes);
app.use('/api/customer', customerRoutes);
app.use('/api/vendor', vendorPortalRoutes);
app.use('/api/marketplace', marketplaceRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/webhooks', webhookRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' });
});

const workerIntervalMs = Number(process.env.NOTIFICATION_WORKER_INTERVAL_MS) || 60_000;
setInterval(() => {
  runNotificationWorkers()
    .then(() => markWorkerRun('notifications'))
    .catch((error) => logger.error('notification-worker failed', {
      error: error?.message || String(error),
      stack: error?.stack
    }));
}, workerIntervalMs);

const paymentWorkerIntervalMs = Number(process.env.PAYMENT_WORKER_INTERVAL_MS) || 60_000;
setInterval(() => {
  runPaymentWorkers()
    .then(() => markWorkerRun('payments'))
    .catch((error) => logger.error('payment-worker failed', {
      error: error?.message || String(error),
      stack: error?.stack
    }));
}, paymentWorkerIntervalMs);

app.use((err, req, res, _next) => {
  const { status, body } = toErrorResponse(err, { requestId: req.requestId });
  if (status >= 500) {
    logger.error('unhandled error', {
      requestId: req.requestId,
      correlationId: req.correlationId,
      error: err.message,
      stack: config.isProduction ? undefined : err.stack
    });
  } else {
    logger.warn('request error', {
      requestId: req.requestId,
      status,
      code: body.code,
      error: err.message
    });
  }
  res.status(status).json(body);
});

const server = app.listen(config.port, () => {
  logger.info('API listening', { port: config.port, env: config.nodeEnv });
});

let shuttingDown = false;
async function gracefulShutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('graceful shutdown started', { signal });
  server.close(async (err) => {
    try {
      await pool.end();
    } catch { /* ignore */ }
    if (err) {
      logger.error('shutdown error', { error: err.message });
      process.exit(1);
    }
    logger.info('graceful shutdown complete');
    process.exit(0);
  });
  setTimeout(() => {
    logger.error('forced shutdown after timeout');
    process.exit(1);
  }, Number(process.env.SHUTDOWN_TIMEOUT_MS) || 25_000).unref();
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));