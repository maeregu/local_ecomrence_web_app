import { query, pool } from '../db/index.js';
import { HttpError } from '../utils/http.js';
import { assertTransition, isRefundable, PaymentStatus } from './payments/paymentStateMachine.js';
import { getPaymentProvider, invokeProvider } from './payments/providers/index.js';
import {
  publishPaymentCreated,
  publishPaymentCaptured,
  publishPaymentFailed,
  publishPaymentRefunded
} from './payments/paymentEvents.js';
import { processRefund, approveRefund } from './refundEngine.js';
import { getPaymentAnalytics } from './paymentAnalytics.js';
import { canCapturePayment } from '../middleware/rbac.js';

const PAYMENT_EXPIRY_HOURS = Number(process.env.PAYMENT_EXPIRY_HOURS) || 24;

async function logProviderCall({ paymentId, provider, operation, request, response, latencyMs, success, error, client }) {
  const db = client || { query };
  await db.query(
    `INSERT INTO payment_provider_logs (payment_id, provider, operation, request_payload, response_payload, latency_ms, success, error_message)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      paymentId,
      provider,
      operation,
      request ? JSON.stringify(request) : null,
      response ? JSON.stringify(response) : null,
      latencyMs || null,
      success,
      error || null
    ]
  );
}

async function logAudit({ paymentId, actorId, action, details, ipAddress, client }) {
  const db = client || { query };
  await db.query(
    `INSERT INTO payment_audit_logs (payment_id, actor_id, action, details, ip_address) VALUES ($1, $2, $3, $4, $5)`,
    [paymentId, actorId || null, action, JSON.stringify(details || {}), ipAddress || null]
  );
}

async function recordTransaction(client, { paymentId, action, fromStatus, toStatus, amountEtb, provider, providerReference, latencyMs, success, error, metadata }) {
  const db = client || { query };
  await db.query(
    `INSERT INTO payment_transactions (payment_id, action, from_status, to_status, amount_etb, provider, provider_reference, latency_ms, success, error_message, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [paymentId, action, fromStatus, toStatus, amountEtb || null, provider || null, providerReference || null, latencyMs || null, success !== false, error || null, JSON.stringify(metadata || {})]
  );
}

async function syncOrderPaymentStatus(client, parentOrderId, status) {
  const db = client || { query };
  const orderStatus = status === PaymentStatus.CAPTURED ? 'paid'
    : status === PaymentStatus.PENDING || status === PaymentStatus.AUTHORIZED ? 'provider_pending'
    : status === PaymentStatus.FAILED ? 'failed'
    : status === PaymentStatus.CANCELLED ? 'cancelled'
    : status === PaymentStatus.REFUNDED || status === PaymentStatus.PARTIALLY_REFUNDED ? 'refunded'
    : 'provider_pending';

  const codStatus = status === PaymentStatus.CAPTURED ? 'collected'
    : status === PaymentStatus.PENDING ? 'collect_on_delivery'
    : orderStatus;

  await db.query(
    `UPDATE parent_orders SET payment_status = $2, updated_at = now() WHERE id = $1`,
    [parentOrderId, orderStatus === 'provider_pending' && status === PaymentStatus.PENDING ? codStatus : orderStatus]
  );
  await db.query(
    `UPDATE orders SET payment_status = $2, updated_at = now() WHERE parent_order_id = $1`,
    [parentOrderId, orderStatus === 'provider_pending' && status === PaymentStatus.PENDING ? codStatus : orderStatus]
  );
}

export async function checkIdempotency(idempotencyKey, scope) {
  if (!idempotencyKey) return null;
  const { rows } = await query(
    `SELECT * FROM payment_idempotency_keys WHERE idempotency_key = $1 AND scope = $2 AND expires_at > now()`,
    [idempotencyKey, scope]
  );
  return rows[0] || null;
}

export async function storeIdempotency(idempotencyKey, scope, paymentId, response, { client } = {}) {
  const db = client || { query };
  await db.query(
    `INSERT INTO payment_idempotency_keys (idempotency_key, scope, payment_id, response)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (idempotency_key) DO NOTHING`,
    [idempotencyKey, scope, paymentId, JSON.stringify(response)]
  );
}

export async function createPayment({
  parentOrderId,
  customerId,
  paymentMethod,
  amountEtb,
  idempotencyKey,
  returnUrl,
  metadata = {}
}, { client } = {}) {
  const db = client || pool;
  const useTransaction = !client;
  const conn = useTransaction ? await pool.connect() : null;
  const tx = client || conn;

  try {
    if (useTransaction) await conn.query('BEGIN');

    if (idempotencyKey) {
      const existing = await checkIdempotency(idempotencyKey, 'create_payment');
      if (existing?.payment_id) {
        const payment = await getPaymentById(existing.payment_id, customerId, 'customer');
        if (useTransaction) await conn.query('COMMIT');
        return { duplicate: true, payment };
      }
    }

    const provider = getPaymentProvider(paymentMethod);
    const order = await tx.query('SELECT * FROM parent_orders WHERE id = $1', [parentOrderId]);
    if (!order.rows[0]) throw new HttpError(404, 'Order not found');
    if (order.rows[0].customer_id !== customerId) throw new HttpError(403, 'Not your order');

    const customer = await tx.query('SELECT id, name, email, phone FROM users WHERE id = $1', [customerId]);
    const expiresAt = new Date(Date.now() + PAYMENT_EXPIRY_HOURS * 60 * 60 * 1000);

    const existingForOrder = await tx.query('SELECT * FROM payments WHERE parent_order_id = $1', [parentOrderId]);
    if (existingForOrder.rows[0]) {
      if (idempotencyKey) {
        await storeIdempotency(idempotencyKey, 'create_payment', existingForOrder.rows[0].id, existingForOrder.rows[0], { client: tx });
      }
      if (useTransaction) await conn.query('COMMIT');
      return { duplicate: true, payment: existingForOrder.rows[0] };
    }

    const insert = await tx.query(
      `INSERT INTO payments (parent_order_id, customer_id, provider, payment_method, status, amount_etb, idempotency_key, expires_at, metadata)
       VALUES ($1, $2, $3, $4, 'pending', $5, $6, $7, $8) RETURNING *`,
      [parentOrderId, customerId, paymentMethod, paymentMethod, amountEtb, idempotencyKey || null, expiresAt, JSON.stringify(metadata)]
    );
    const payment = insert.rows[0];

    const start = Date.now();
    const result = await provider.createPayment({
      payment,
      order: order.rows[0],
      customer: customer.rows[0],
      returnUrl,
      metadata
    });
    const latencyMs = Date.now() - start;

    await logProviderCall({
      paymentId: payment.id,
      provider: paymentMethod,
      operation: 'create',
      request: { parentOrderId, amountEtb },
      response: result,
      latencyMs,
      success: result.success !== false,
      error: result.error,
      client: tx
    });

    if (!result.success) {
      const failed = await tx.query(
        `UPDATE payments SET status = 'failed', failed_at = now(), failure_reason = $2, updated_at = now() WHERE id = $1 RETURNING *`,
        [payment.id, result.error || 'Payment creation failed']
      );
      await recordTransaction(tx, {
        paymentId: payment.id,
        action: 'create',
        fromStatus: PaymentStatus.PENDING,
        toStatus: PaymentStatus.FAILED,
        provider: paymentMethod,
        latencyMs,
        success: false,
        error: result.error
      });
      await syncOrderPaymentStatus(tx, parentOrderId, PaymentStatus.FAILED);
      await publishPaymentFailed(failed.rows[0], result.error, { client: tx });
      if (useTransaction) await conn.query('COMMIT');
      throw new HttpError(422, result.error || 'Payment could not be created');
    }

    const updated = await tx.query(
      `UPDATE payments SET provider_reference = $2, provider_transaction_id = $3,
       metadata = metadata || $4::jsonb, updated_at = now() WHERE id = $1 RETURNING *`,
      [payment.id, result.providerReference, result.providerTransactionId || null, JSON.stringify(result.metadata || {})]
    );

    await recordTransaction(tx, {
      paymentId: payment.id,
      action: 'create',
      fromStatus: null,
      toStatus: PaymentStatus.PENDING,
      amountEtb,
      provider: paymentMethod,
      providerReference: result.providerReference,
      latencyMs,
      metadata: result.metadata
    });

    await syncOrderPaymentStatus(tx, parentOrderId, PaymentStatus.PENDING);
    await publishPaymentCreated(updated.rows[0], { client: tx });

    if (idempotencyKey) {
      await storeIdempotency(idempotencyKey, 'create_payment', payment.id, updated.rows[0], { client: tx });
    }

    if (useTransaction) await conn.query('COMMIT');

    return {
      payment: updated.rows[0],
      checkoutUrl: result.checkoutUrl || null,
      providerReference: result.providerReference
    };
  } catch (error) {
    if (useTransaction) await conn.query('ROLLBACK');
    throw error;
  } finally {
    if (conn) conn.release();
  }
}

export async function authorizePayment(paymentId, userId, role) {
  if (role !== 'admin') {
    throw new HttpError(403, 'Only admins can authorize payments');
  }
  const payment = await getPaymentForAction(paymentId, userId, role);
  assertTransition(payment.status, PaymentStatus.AUTHORIZED);

  const provider = getPaymentProvider(payment.payment_method);
  const start = Date.now();
  const result = await provider.authorizePayment({ payment });
  const latencyMs = Date.now() - start;

  if (!result.success) throw new HttpError(422, result.error || 'Authorization failed');

  const { rows } = await query(
    `UPDATE payments SET status = 'authorized', authorized_at = now(), provider_reference = COALESCE($2, provider_reference),
     provider_transaction_id = COALESCE($3, provider_transaction_id), updated_at = now() WHERE id = $1 RETURNING *`,
    [paymentId, result.providerReference, result.providerTransactionId]
  );

  await recordTransaction({ query }, {
    paymentId,
    action: 'authorize',
    fromStatus: payment.status,
    toStatus: PaymentStatus.AUTHORIZED,
    provider: payment.payment_method,
    providerReference: result.providerReference,
    latencyMs
  });

  await logProviderCall({ paymentId, provider: payment.payment_method, operation: 'authorize', response: result, latencyMs, success: true });
  return rows[0];
}

export async function capturePayment(paymentId, userId, role, { actorIp, actorUser } = {}) {
  const payment = await getPaymentForAction(paymentId, userId, role);
  const user = actorUser || { id: userId, role };
  if (!canCapturePayment(user, payment)) {
    throw new HttpError(403, 'Not allowed to capture this payment method in your role');
  }
  assertTransition(payment.status, PaymentStatus.CAPTURED);

  const provider = getPaymentProvider(payment.payment_method);
  const start = Date.now();
  const result = await provider.capturePayment({ payment });
  const latencyMs = Date.now() - start;

  if (!result.success) throw new HttpError(422, result.error || 'Capture failed');

  const capturedAmount = result.capturedAmountEtb || payment.amount_etb;
  const { rows } = await query(
    `UPDATE payments SET status = 'captured', captured_amount_etb = $2, captured_at = now(), updated_at = now() WHERE id = $1 RETURNING *`,
    [paymentId, capturedAmount]
  );

  await recordTransaction({ query }, {
    paymentId,
    action: 'capture',
    fromStatus: payment.status,
    toStatus: PaymentStatus.CAPTURED,
    amountEtb: capturedAmount,
    provider: payment.payment_method,
    latencyMs
  });

  await syncOrderPaymentStatus({ query }, payment.parent_order_id, PaymentStatus.CAPTURED);
  await publishPaymentCaptured(rows[0]);
  await logAudit({ paymentId, actorId: userId, action: 'capture', details: { amountEtb: capturedAmount }, ipAddress: actorIp });
  await logProviderCall({ paymentId, provider: payment.payment_method, operation: 'capture', response: result, latencyMs, success: true });

  return rows[0];
}

export async function cancelPayment(paymentId, userId, role, reason = 'Cancelled') {
  const payment = await getPaymentForAction(paymentId, userId, role);
  assertTransition(payment.status, PaymentStatus.CANCELLED);

  const provider = getPaymentProvider(payment.payment_method);
  const result = await provider.cancelPayment({ payment, reason });
  if (!result.success) throw new HttpError(422, result.error || 'Cancel failed');

  const { rows } = await query(
    `UPDATE payments SET status = 'cancelled', cancelled_at = now(), updated_at = now() WHERE id = $1 RETURNING *`,
    [paymentId]
  );

  await recordTransaction({ query }, {
    paymentId,
    action: 'cancel',
    fromStatus: payment.status,
    toStatus: PaymentStatus.CANCELLED,
    provider: payment.payment_method
  });

  await syncOrderPaymentStatus({ query }, payment.parent_order_id, PaymentStatus.CANCELLED);
  return rows[0];
}

export async function refundPayment(paymentId, {
  amountEtb,
  reason,
  initiatedBy,
  requiresApproval = false,
  actorRole = 'admin',
  actorUserId = null
}) {
  return processRefund({
    paymentId,
    amountEtb,
    reason,
    initiatedBy,
    requiresApproval,
    actorRole,
    actorUserId
  });
}

export async function approvePaymentRefund(refundId, approvedBy) {
  return approveRefund(refundId, approvedBy);
}

export async function verifyPayment(paymentId, userId, role) {
  const payment = await getPaymentForAction(paymentId, userId, role);
  const provider = getPaymentProvider(payment.payment_method);
  const start = Date.now();
  const result = await provider.verifyPayment({ payment });
  const latencyMs = Date.now() - start;

  await logProviderCall({
    paymentId,
    provider: payment.payment_method,
    operation: 'verify',
    response: result,
    latencyMs,
    success: result.success !== false
  });

  if (result.success && result.status === PaymentStatus.CAPTURED && payment.status !== PaymentStatus.CAPTURED) {
    return capturePayment(paymentId, userId, role);
  }

  return { payment, verification: result };
}

export async function retryPayment(paymentId, userId, role, { idempotencyKey } = {}) {
  const payment = await getPaymentForAction(paymentId, userId, role);
  if (!['pending', 'failed'].includes(payment.status)) {
    throw new HttpError(422, 'Payment cannot be retried in current status');
  }

  if (idempotencyKey) {
    const existing = await checkIdempotency(idempotencyKey, 'retry_payment');
    if (existing?.response) return JSON.parse(existing.response);
  }

  const provider = getPaymentProvider(payment.payment_method);
  const customer = await query('SELECT id, name, email, phone FROM users WHERE id = $1', [payment.customer_id]);
  const order = await query('SELECT * FROM parent_orders WHERE id = $1', [payment.parent_order_id]);

  const start = Date.now();
  const result = await provider.createPayment({
    payment,
    order: order.rows[0],
    customer: customer.rows[0]
  });
  const latencyMs = Date.now() - start;

  if (!result.success) {
    await query(
      `UPDATE payments SET status = 'failed', failed_at = now(), failure_reason = $2, updated_at = now() WHERE id = $1`,
      [paymentId, result.error]
    );
    throw new HttpError(422, result.error || 'Retry failed');
  }

  const { rows } = await query(
    `UPDATE payments SET status = 'pending', provider_reference = $2, failed_at = NULL, failure_reason = NULL,
     expires_at = $3, updated_at = now() WHERE id = $1 RETURNING *`,
    [paymentId, result.providerReference, new Date(Date.now() + PAYMENT_EXPIRY_HOURS * 60 * 60 * 1000)]
  );

  await recordTransaction({ query }, {
    paymentId,
    action: 'retry',
    fromStatus: payment.status,
    toStatus: PaymentStatus.PENDING,
    provider: payment.payment_method,
    providerReference: result.providerReference,
    latencyMs
  });

  const response = { payment: rows[0], checkoutUrl: result.checkoutUrl };
  if (idempotencyKey) await storeIdempotency(idempotencyKey, 'retry_payment', paymentId, response);
  return response;
}

export async function getPaymentStatus(paymentId, userId, role) {
  const payment = await getPaymentForAction(paymentId, userId, role);
  const transactions = await query(
    'SELECT * FROM payment_transactions WHERE payment_id = $1 ORDER BY created_at DESC LIMIT 20',
    [paymentId]
  );
  return { payment, transactions: transactions.rows };
}

export async function getTransactionHistory(paymentId, userId, role) {
  const payment = await getPaymentForAction(paymentId, userId, role);
  const { rows } = await query(
    'SELECT * FROM payment_transactions WHERE payment_id = $1 ORDER BY created_at ASC',
    [paymentId]
  );
  const refunds = await query(
    'SELECT * FROM payment_refunds WHERE payment_id = $1 ORDER BY created_at ASC',
    [paymentId]
  );
  return { payment, transactions: rows, refunds: refunds.rows };
}

export async function getPaymentById(paymentId, userId, role) {
  return getPaymentForAction(paymentId, userId, role);
}

export async function getPaymentByParentOrder(parentOrderId, userId, role) {
  const params = [parentOrderId];
  let scope = '';
  if (role !== 'admin') {
    params.push(userId);
    scope = 'AND p.customer_id = $2';
  }
  const { rows } = await query(
    `SELECT p.* FROM payments p WHERE p.parent_order_id = $1 ${scope}`,
    params
  );
  if (!rows[0]) throw new HttpError(404, 'Payment not found');
  return rows[0];
}

export async function listPayments(userId, role, { page = 1, limit = 20, status, provider } = {}) {
  const offset = (page - 1) * limit;
  const params = [];
  let where = 'WHERE true';
  if (role !== 'admin') {
    params.push(userId);
    where += ` AND p.customer_id = $${params.length}`;
  }
  if (status) { params.push(status); where += ` AND p.status = $${params.length}`; }
  if (provider) { params.push(provider); where += ` AND p.provider = $${params.length}`; }
  params.push(limit, offset);

  const { rows } = await query(
    `SELECT p.*, po.order_number FROM payments p
     JOIN parent_orders po ON po.id = p.parent_order_id
     ${where} ORDER BY p.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { items: rows, meta: { page, limit } };
}

export async function checkCodEligibility({ parentOrderId, customerId, deliveryZone, amountEtb, vendorIds = [] }) {
  const provider = getPaymentProvider('cash_on_delivery');
  const fakePayment = { id: 'check', parent_order_id: parentOrderId, amount_etb: amountEtb };
  const order = { delivery_zone: deliveryZone };
  const result = await provider.createPayment({ payment: fakePayment, order, customer: { id: customerId } });
  return { eligible: result.success !== false, reason: result.error || null };
}

async function getPaymentForAction(paymentId, userId, role) {
  const { rows } = await query('SELECT * FROM payments WHERE id = $1', [paymentId]);
  if (!rows[0]) throw new HttpError(404, 'Payment not found');
  if (role !== 'admin' && rows[0].customer_id !== userId) throw new HttpError(403, 'Not your payment');
  return rows[0];
}

export async function processWebhook(provider, { payload, signature, rawBody, headers = {} }) {
  const adapter = getPaymentProvider(provider);
  if (!adapter.verifyWebhook) throw new HttpError(400, 'Provider does not support webhooks');

  const verification = await adapter.verifyWebhook({ payload, signature, rawBody });
  const idempotencyKey = verification.idempotencyKey || `${provider}:${verification.providerReference}`;

  if (!verification.signatureValid) {
    await query(
      `INSERT INTO payment_webhook_logs (provider, event_type, signature_valid, replay_detected, payload, headers, status, error_message, processed_at)
       VALUES ($1, $2, false, false, $3, $4, 'rejected', 'Invalid signature', now())`,
      [provider, verification.eventType, JSON.stringify(payload), JSON.stringify(headers)]
    );
    throw new HttpError(401, 'Invalid webhook signature');
  }

  const replay = idempotencyKey ? await query(
    'SELECT id FROM payment_webhook_logs WHERE provider = $1 AND idempotency_key = $2',
    [provider, idempotencyKey]
  ) : { rows: [] };

  const logInsert = await query(
    `INSERT INTO payment_webhook_logs (provider, event_type, idempotency_key, signature_valid, replay_detected, payload, headers, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'queued') RETURNING *`,
    [provider, verification.eventType, idempotencyKey, verification.signatureValid, replay.rows.length > 0, JSON.stringify(payload), JSON.stringify(headers)]
  );

  if (replay.rows.length > 0) {
    await query(
      `UPDATE payment_webhook_logs SET status = 'duplicate', processed_at = now() WHERE id = $1`,
      [logInsert.rows[0].id]
    );
    return { duplicate: true, webhookLogId: logInsert.rows[0].id };
  }

  await query(
    `INSERT INTO payment_webhook_queue (webhook_log_id, provider) VALUES ($1, $2)`,
    [logInsert.rows[0].id, provider]
  );

  return { queued: true, webhookLogId: logInsert.rows[0].id };
}

export async function processWebhookQueue() {
  const pending = await query(
    `SELECT q.*, w.payload, w.idempotency_key, w.event_type
     FROM payment_webhook_queue q
     JOIN payment_webhook_logs w ON w.id = q.webhook_log_id
     WHERE q.status = 'pending' AND q.next_retry_at <= now()
     LIMIT 25`
  );

  let processed = 0;
  for (const row of pending.rows) {
    try {
      const payload = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
      const provider = getPaymentProvider(row.provider);
      const verification = await provider.verifyWebhook({ payload });

      if (verification.providerReference) {
        const payment = await query(
          'SELECT * FROM payments WHERE provider_reference = $1 OR id::text = replace($1, $2 || \'-\', \'\')',
          [verification.providerReference, row.provider.replace('_', '')]
        );
        if (payment.rows[0] && verification.status === PaymentStatus.CAPTURED) {
          await capturePayment(payment.rows[0].id, payment.rows[0].customer_id, 'admin');
          await query('UPDATE payment_webhook_logs SET payment_id = $2, status = \'processed\', processed_at = now() WHERE id = $1', [row.webhook_log_id, payment.rows[0].id]);
        }
      }

      await query(`UPDATE payment_webhook_queue SET status = 'completed', updated_at = now() WHERE id = $1`, [row.id]);
      processed += 1;
    } catch (error) {
      const backoff = Math.min(60, 2 ** row.attempts);
      await query(
        `UPDATE payment_webhook_queue SET attempts = attempts + 1, last_error = $2,
         next_retry_at = now() + ($3 || ' minutes')::interval, status = CASE WHEN attempts + 1 >= max_attempts THEN 'failed' ELSE 'pending' END, updated_at = now()
         WHERE id = $1`,
        [row.id, error.message, String(backoff)]
      );
    }
  }
  return { processed };
}

export async function expireStalePayments() {
  const { rows } = await query(
    `UPDATE payments SET status = 'expired', expired_at = now(), updated_at = now()
     WHERE status IN ('pending', 'authorized') AND expires_at < now() RETURNING *`
  );
  for (const payment of rows) {
    await recordTransaction({ query }, {
      paymentId: payment.id,
      action: 'expire',
      fromStatus: payment.status,
      toStatus: PaymentStatus.EXPIRED,
      provider: payment.provider
    });
    await syncOrderPaymentStatus({ query }, payment.parent_order_id, PaymentStatus.EXPIRED);
  }
  return { expired: rows.length };
}

export async function runPaymentWorkers() {
  const [webhooks, expired] = await Promise.all([
    processWebhookQueue(),
    expireStalePayments()
  ]);
  return { webhooks, expired };
}

export { getPaymentAnalytics, isRefundable };
