import { query, pool } from '../db/index.js';
import { HttpError } from '../utils/http.js';
import { publishDomainEvent, DomainEvents } from './eventBus.js';

const DEFAULT_COMMISSION_RATE = Number(process.env.MARKETPLACE_COMMISSION_RATE) || 2.5;

async function getCommissionRate() {
  const { rows } = await query(
    "SELECT value FROM platform_settings WHERE key = 'marketplace_fees' LIMIT 1"
  );
  if (rows[0]?.value?.transactionFeePercent) {
    return Number(rows[0].value.transactionFeePercent);
  }
  return DEFAULT_COMMISSION_RATE;
}

export function calculateSettlement({ grossAmountEtb, commissionRate }) {
  const rate = commissionRate ?? DEFAULT_COMMISSION_RATE;
  const commissionEtb = Math.round((grossAmountEtb * rate / 100) * 100) / 100;
  const vendorEarningsEtb = Math.round((grossAmountEtb - commissionEtb) * 100) / 100;
  return {
    grossAmountEtb,
    commissionRate: rate,
    commissionEtb,
    vendorEarningsEtb,
    platformEarningsEtb: commissionEtb
  };
}

export async function createSettlementBatch({ periodStart, periodEnd, createdBy }) {
  const commissionRate = await getCommissionRate();
  const batchNumber = `SET-${Date.now().toString(36).toUpperCase()}`;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const captured = await client.query(
      `SELECT p.id AS payment_id, p.captured_amount_etb, o.id AS order_id, o.vendor_id, o.total_etb
       FROM payments p
       JOIN orders o ON o.parent_order_id = p.parent_order_id
       WHERE p.status IN ('captured', 'partially_refunded')
         AND p.captured_at >= $1 AND p.captured_at < $2
         AND NOT EXISTS (
           SELECT 1 FROM settlement_items si WHERE si.order_id = o.id AND si.payment_id = p.id
         )`,
      [periodStart, periodEnd]
    );

    if (!captured.rows.length) {
      throw new HttpError(422, 'No captured payments found for settlement period');
    }

    let totalGross = 0;
    let totalCommission = 0;
    let totalVendor = 0;

    const batchInsert = await client.query(
      `INSERT INTO settlement_batches (batch_number, period_start, period_end, created_by, status)
       VALUES ($1, $2, $3, $4, 'draft') RETURNING *`,
      [batchNumber, periodStart, periodEnd, createdBy]
    );
    const batch = batchInsert.rows[0];

    for (const row of captured.rows) {
      const gross = Number(row.total_etb);
      const calc = calculateSettlement({ grossAmountEtb: gross, commissionRate });
      totalGross += gross;
      totalCommission += calc.commissionEtb;
      totalVendor += calc.vendorEarningsEtb;

      await client.query(
        `INSERT INTO settlement_items (batch_id, vendor_id, order_id, payment_id, gross_amount_etb, commission_rate, commission_etb, vendor_earnings_etb, platform_earnings_etb)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [batch.id, row.vendor_id, row.order_id, row.payment_id, gross, calc.commissionRate, calc.commissionEtb, calc.vendorEarningsEtb, calc.platformEarningsEtb]
      );
    }

    const updated = await client.query(
      `UPDATE settlement_batches SET total_gross_etb = $2, total_commission_etb = $3,
       total_vendor_earnings_etb = $4, total_platform_earnings_etb = $5, updated_at = now()
       WHERE id = $1 RETURNING *`,
      [batch.id, totalGross, totalCommission, totalVendor, totalCommission]
    );

    await client.query('COMMIT');
    return updated.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function finalizeSettlementBatch(batchId, finalizedBy) {
  const { rows } = await query(
    `UPDATE settlement_batches SET status = 'finalized', finalized_at = now(), updated_at = now()
     WHERE id = $1 AND status = 'draft' RETURNING *`,
    [batchId]
  );
  if (!rows[0]) throw new HttpError(404, 'Settlement batch not found or already finalized');

  await query(
    `UPDATE settlement_items SET status = 'finalized' WHERE batch_id = $1`,
    [batchId]
  );

  const vendors = await query(
    `SELECT vendor_id, sum(vendor_earnings_etb) AS total FROM settlement_items WHERE batch_id = $1 GROUP BY vendor_id`,
    [batchId]
  );

  for (const v of vendors.rows) {
    await publishDomainEvent(DomainEvents.PAYOUT_PROCESSED, {
      vendorId: v.vendor_id,
      batchId,
      amountEtb: v.total
    }, { idempotencyKey: `payout:${batchId}:${v.vendor_id}` });
  }

  return rows[0];
}

export async function getSettlementBatch(batchId) {
  const batch = await query('SELECT * FROM settlement_batches WHERE id = $1', [batchId]);
  if (!batch.rows[0]) throw new HttpError(404, 'Settlement batch not found');

  const items = await query(
    `SELECT si.*, v.business_name, o.order_number FROM settlement_items si
     JOIN vendors v ON v.id = si.vendor_id
     JOIN orders o ON o.id = si.order_id
     WHERE si.batch_id = $1 ORDER BY si.created_at`,
    [batchId]
  );

  return { ...batch.rows[0], items: items.rows };
}

export async function listSettlementBatches({ page = 1, limit = 20, status } = {}) {
  const offset = (page - 1) * limit;
  const params = [];
  let where = 'WHERE true';
  if (status) { params.push(status); where += ` AND status = $${params.length}`; }
  params.push(limit, offset);

  const { rows } = await query(
    `SELECT * FROM settlement_batches ${where} ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { items: rows, meta: { page, limit } };
}

export async function getVendorEarnings(vendorId, { days = 30 } = {}) {
  const { rows } = await query(
    `SELECT coalesce(sum(si.vendor_earnings_etb), 0) AS total, count(*)::int AS order_count
     FROM settlement_items si
     WHERE si.vendor_id = $1 AND si.created_at >= now() - ($2 || ' days')::interval`,
    [vendorId, days]
  );
  return rows[0];
}
