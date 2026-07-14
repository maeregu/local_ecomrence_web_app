import { pool } from '../db/index.js';
import { listPaymentProviders } from './payments/providers/index.js';

const startedAt = Date.now();
let lastWorkerRun = { notifications: null, payments: null };

export function markWorkerRun(type) {
  lastWorkerRun[type] = new Date().toISOString();
}

export async function getLiveness() {
  return {
    status: 'ok',
    service: 'mekelle-market-api',
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    timestamp: new Date().toISOString()
  };
}

export async function getReadiness() {
  const checks = {};
  let ready = true;

  // Database
  const dbStart = Date.now();
  try {
    await pool.query('SELECT 1');
    checks.database = { status: 'up', latencyMs: Date.now() - dbStart };
  } catch (error) {
    ready = false;
    checks.database = { status: 'down', error: error.message, latencyMs: Date.now() - dbStart };
  }

  // Payment provider registry
  const providers = listPaymentProviders();
  checks.paymentProviders = {
    status: 'up',
    enabled: providers.filter((p) => p.enabled !== false).map((p) => p.name),
    disabled: providers.filter((p) => p.enabled === false).map((p) => p.name)
  };

  // Notification channels (console adapters = degraded but present)
  checks.notificationProviders = {
    status: 'up',
    channels: ['in_app', 'email', 'sms', 'push'],
    mode: process.env.NODE_ENV === 'production' ? 'configured' : 'console_stub'
  };

  // Background workers heartbeat
  const workerStaleMs = Number(process.env.WORKER_STALE_MS) || 5 * 60_000;
  const now = Date.now();
  const notifAge = lastWorkerRun.notifications ? now - Date.parse(lastWorkerRun.notifications) : null;
  const payAge = lastWorkerRun.payments ? now - Date.parse(lastWorkerRun.payments) : null;
  checks.workers = {
    status: 'up',
    notifications: {
      lastRun: lastWorkerRun.notifications,
      stale: notifAge != null ? notifAge > workerStaleMs : false
    },
    payments: {
      lastRun: lastWorkerRun.payments,
      stale: payAge != null ? payAge > workerStaleMs : false
    }
  };

  return {
    status: ready ? 'ready' : 'not_ready',
    ready,
    checks,
    timestamp: new Date().toISOString()
  };
}

export async function getMetricsSnapshot() {
  const readiness = await getReadiness();
  let paymentCounts = [];
  let queueDepth = 0;
  try {
    const payments = await pool.query(
      `SELECT status, count(*)::int AS count FROM payments GROUP BY status`
    );
    paymentCounts = payments.rows;
    const queue = await pool.query(
      `SELECT count(*)::int AS count FROM payment_webhook_queue WHERE status = 'pending'`
    );
    queueDepth = queue.rows[0]?.count || 0;
  } catch {
    // metrics best-effort when tables missing in early boot
  }

  return {
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    database: readiness.checks.database,
    paymentQueueDepth: queueDepth,
    paymentsByStatus: paymentCounts,
    memory: {
      rss: process.memoryUsage().rss,
      heapUsed: process.memoryUsage().heapUsed,
      heapTotal: process.memoryUsage().heapTotal
    },
    timestamp: new Date().toISOString()
  };
}
