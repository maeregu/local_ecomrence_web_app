import { query, pool } from '../db/index.js';
import { HttpError } from '../utils/http.js';
import { assertTransition, isRefundable, PaymentStatus } from './payments/paymentStateMachine.js';
import { getPaymentProvider } from './payments/providers/index.js';
import { publishPaymentRefunded } from './payments/paymentEvents.js';

const AUTO_APPROVE_THRESHOLD_ETB = Number(process.env.REFUND_AUTO_APPROVE_THRESHOLD) || 5000;

export async function processRefund({
  paymentId,
  amountEtb,
  reason,
  initiatedBy,
  requiresApproval = false,
  actorRole = 'admin',
  actorUserId = null
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const paymentResult = await client.query('SELECT * FROM payments WHERE id = $1 FOR UPDATE', [paymentId]);
    const payment = paymentResult.rows[0];
    if (!payment) throw new HttpError(404, 'Payment not found');
    if (!isRefundable(payment.status)) {
      throw new HttpError(422, 'Payment is not refundable in current status');
    }

    if (actorRole === 'vendor') {
      const ownership = await client.query(
        `SELECT 1 FROM orders o
         JOIN vendors v ON v.id = o.vendor_id
         WHERE o.parent_order_id = $1 AND v.user_id = $2
         LIMIT 1`,
        [payment.parent_order_id, actorUserId || initiatedBy]
      );
      if (!ownership.rows[0]) {
        throw new HttpError(403, 'Vendors can only refund payments for their own orders');
      }
    } else if (actorRole !== 'admin') {
      throw new HttpError(403, 'Only admin or order vendor can initiate refunds');
    }

    const captured = Number(payment.captured_amount_etb || payment.amount_etb);
    const alreadyRefunded = Number(payment.refunded_amount_etb);
    const remaining = captured - alreadyRefunded;

    if (amountEtb > remaining) {
      throw new HttpError(422, `Refund amount exceeds remaining balance (${remaining} ETB)`);
    }

    const needsApproval = requiresApproval || amountEtb > AUTO_APPROVE_THRESHOLD_ETB;
    const refundInsert = await client.query(
      `INSERT INTO payment_refunds (payment_id, amount_etb, reason, initiated_by, requires_approval, status)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [paymentId, amountEtb, reason, initiatedBy, needsApproval, needsApproval ? 'pending_approval' : 'processing']
    );
    const refund = refundInsert.rows[0];

    if (needsApproval) {
      await client.query('COMMIT');
      return { refund, status: 'pending_approval', message: 'Refund requires admin approval' };
    }

    const result = await executeRefund(client, payment, refund);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function approveRefund(refundId, approvedBy) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const refundResult = await client.query(
      `SELECT r.*, p.*, r.id AS refund_id, r.status AS refund_status, r.amount_etb AS refund_amount, r.reason AS refund_reason
       FROM payment_refunds r JOIN payments p ON p.id = r.payment_id
       WHERE r.id = $1 FOR UPDATE`,
      [refundId]
    );
    const row = refundResult.rows[0];
    if (!row) throw new HttpError(404, 'Refund not found');
    if (row.refund_status !== 'pending_approval') {
      throw new HttpError(422, 'Refund is not pending approval');
    }

    await client.query(
      `UPDATE payment_refunds SET approved_by = $2, status = 'processing' WHERE id = $1`,
      [refundId, approvedBy]
    );

    const payment = { ...row, id: row.payment_id, status: row.status, amount_etb: row.amount_etb, refunded_amount_etb: row.refunded_amount_etb };
    const refund = { id: row.refund_id, amount_etb: row.refund_amount, reason: row.refund_reason };

    const result = await executeRefund(client, payment, refund, approvedBy);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function executeRefund(client, payment, refund, approvedBy = null) {
  const provider = getPaymentProvider(payment.payment_method);
  let providerResult = { success: true, refundId: `ref-${refund.id}` };

  if (provider.refundPayment) {
    providerResult = await provider.refundPayment({
      payment,
      amountEtb: refund.amount_etb,
      reason: refund.reason
    });
    if (!providerResult.success) {
      await client.query(
        `UPDATE payment_refunds SET status = 'failed', metadata = metadata || $2::jsonb WHERE id = $1`,
        [refund.id, JSON.stringify({ error: providerResult.error })]
      );
      throw new HttpError(422, providerResult.error || 'Provider refund failed');
    }
  }

  const newRefunded = Number(payment.refunded_amount_etb) + Number(refund.amount_etb);
  const captured = Number(payment.captured_amount_etb || payment.amount_etb);
  const newStatus = newRefunded >= captured ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED;

  assertTransition(payment.status, newStatus);

  const updated = await client.query(
    `UPDATE payments SET status = $2, refunded_amount_etb = $3, updated_at = now() WHERE id = $1 RETURNING *`,
    [payment.id, newStatus, newRefunded]
  );

  await client.query(
    `UPDATE payment_refunds SET status = 'completed', provider_refund_id = $2, processed_at = now(),
     approved_by = COALESCE($3, approved_by) WHERE id = $1`,
    [refund.id, providerResult.refundId, approvedBy]
  );

  await client.query(
    `INSERT INTO payment_transactions (payment_id, action, from_status, to_status, amount_etb, provider, provider_reference, success, metadata)
     VALUES ($1, 'refund', $2, $3, $4, $5, $6, true, $7)`,
    [payment.id, payment.status, newStatus, refund.amount_etb, payment.provider, providerResult.refundId, JSON.stringify({ reason: refund.reason })]
  );

  await client.query(
    `INSERT INTO payment_audit_logs (payment_id, actor_id, action, details) VALUES ($1, $2, 'refund', $3)`,
    [payment.id, approvedBy || refund.initiated_by, JSON.stringify({ refundId: refund.id, amountEtb: refund.amount_etb, reason: refund.reason })]
  );

  await publishPaymentRefunded(updated.rows[0], refund, { client });

  return { refund: { ...refund, status: 'completed' }, payment: updated.rows[0] };
}

export async function listRefunds({ paymentId, status, page = 1, limit = 20 } = {}) {
  const offset = (page - 1) * limit;
  const params = [];
  let where = 'WHERE true';
  if (paymentId) { params.push(paymentId); where += ` AND r.payment_id = $${params.length}`; }
  if (status) { params.push(status); where += ` AND r.status = $${params.length}`; }
  params.push(limit, offset);

  const { rows } = await query(
    `SELECT r.*, p.parent_order_id, p.payment_method FROM payment_refunds r
     JOIN payments p ON p.id = r.payment_id
     ${where} ORDER BY r.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { items: rows, meta: { page, limit } };
}
