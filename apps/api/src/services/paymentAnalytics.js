import { query } from '../db/index.js';

export async function getPaymentAnalytics({ days = 30, provider } = {}) {
  const params = [days];
  let providerClause = '';
  if (provider) {
    params.push(provider);
    providerClause = `AND p.provider = $${params.length}`;
  }

  const statusCounts = await query(
    `SELECT p.status, count(*)::int AS count, coalesce(sum(p.amount_etb), 0) AS total_etb
     FROM payments p
     WHERE p.created_at >= now() - ($1 || ' days')::interval ${providerClause}
     GROUP BY p.status`,
    params
  );

  const refunds = await query(
    `SELECT count(*)::int AS count, coalesce(sum(r.amount_etb), 0) AS total_etb
     FROM payment_refunds r
     JOIN payments p ON p.id = r.payment_id
     WHERE r.created_at >= now() - ($1 || ' days')::interval AND r.status = 'completed' ${providerClause}`,
    params
  );

  const latency = await query(
    `SELECT provider, operation, round(avg(latency_ms))::int AS avg_latency_ms, count(*)::int AS calls
     FROM payment_provider_logs
     WHERE created_at >= now() - ($1 || ' days')::interval ${provider ? `AND provider = $${params.length}` : ''}
     GROUP BY provider, operation`,
    provider ? params : [days]
  );

  const availability = await query(
    `SELECT provider,
       round(100.0 * sum(CASE WHEN success THEN 1 ELSE 0 END) / nullif(count(*), 0), 2) AS success_rate
     FROM payment_provider_logs
     WHERE created_at >= now() - ($1 || ' days')::interval
     GROUP BY provider`,
    [days]
  );

  const byStatus = Object.fromEntries(statusCounts.rows.map((r) => [r.status, { count: r.count, totalEtb: Number(r.total_etb) }]));

  return {
    successful: (byStatus.captured?.count || 0),
    failed: (byStatus.failed?.count || 0),
    pending: (byStatus.pending?.count || 0) + (byStatus.authorized?.count || 0),
    refunded: (byStatus.refunded?.count || 0) + (byStatus.partially_refunded?.count || 0),
    refunds: {
      count: refunds.rows[0]?.count || 0,
      totalEtb: Number(refunds.rows[0]?.total_etb || 0)
    },
    revenue: {
      capturedEtb: byStatus.captured?.totalEtb || 0,
      grossEtb: statusCounts.rows.reduce((s, r) => s + Number(r.total_etb), 0)
    },
    chargebacksReady: true,
    gatewayLatency: latency.rows,
    providerAvailability: availability.rows,
    byStatus: statusCounts.rows
  };
}

export async function cacheProviderMetadata(provider, cacheKey, value, ttlSeconds = 3600) {
  await query(
    `INSERT INTO payment_provider_metadata_cache (provider, cache_key, value, expires_at)
     VALUES ($1, $2, $3, now() + ($4 || ' seconds')::interval)
     ON CONFLICT (provider, cache_key) DO UPDATE SET value = $3, expires_at = now() + ($4 || ' seconds')::interval`,
    [provider, cacheKey, JSON.stringify(value), ttlSeconds]
  );
}

export async function getCachedProviderMetadata(provider, cacheKey) {
  const { rows } = await query(
    `SELECT value FROM payment_provider_metadata_cache
     WHERE provider = $1 AND cache_key = $2 AND expires_at > now()`,
    [provider, cacheKey]
  );
  return rows[0]?.value || null;
}

export async function purgeExpiredMetadataCache() {
  const { rowCount } = await query('DELETE FROM payment_provider_metadata_cache WHERE expires_at < now()');
  return { purged: rowCount };
}
