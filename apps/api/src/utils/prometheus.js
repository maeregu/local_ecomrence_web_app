// Prometheus-compatible text exposition for scraper / Grafana agent.
// In addition to JSON /metrics for humans.

export function toPrometheusText({ readiness, http, snapshot }) {
  const lines = [];
  const ready = readiness?.ready ? 1 : 0;
  const dbUp = readiness?.checks?.database?.status === 'up' ? 1 : 0;
  const dbLatency = readiness?.checks?.database?.latencyMs ?? 0;
  lines.push('# HELP mekelle_ready API readiness (1=ready)');
  lines.push('# TYPE mekelle_ready gauge');
  lines.push(`mekelle_ready ${ready}`);
  lines.push('# HELP mekelle_database_up Database connectivity');
  lines.push('# TYPE mekelle_database_up gauge');
  lines.push(`mekelle_database_up ${dbUp}`);
  lines.push('# HELP mekelle_database_latency_ms Database ping latency');
  lines.push('# TYPE mekelle_database_latency_ms gauge');
  lines.push(`mekelle_database_latency_ms ${dbLatency}`);
  lines.push('# HELP mekelle_http_latency_p95_ms HTTP p95 latency');
  lines.push('# TYPE mekelle_http_latency_p95_ms gauge');
  lines.push(`mekelle_http_latency_p95_ms ${http?.latency?.p95 ?? 0}`);
  lines.push('# HELP mekelle_payment_queue_depth Pending webhook jobs');
  lines.push('# TYPE mekelle_payment_queue_depth gauge');
  lines.push(`mekelle_payment_queue_depth ${snapshot?.paymentQueueDepth ?? 0}`);
  lines.push('# HELP mekelle_nodejs_heap_used_bytes Process heap used');
  lines.push('# TYPE mekelle_nodejs_heap_used_bytes gauge');
  lines.push(`mekelle_nodejs_heap_used_bytes ${snapshot?.memory?.heapUsed ?? 0}`);
  lines.push('# HELP mekelle_http_requests_total HTTP requests by status');
  lines.push('# TYPE mekelle_http_requests_total counter');
  for (const [status, count] of Object.entries(http?.requestsByStatus || {})) {
    lines.push(`mekelle_http_requests_total{status="${status}"} ${count}`);
  }
  lines.push('# HELP mekelle_http_requests_5xx HTTP 5xx responses');
  lines.push('# TYPE mekelle_http_requests_5xx counter');
  const fiveXx = Object.entries(http?.requestsByStatus || {})
    .filter(([s]) => String(s).startsWith('5'))
    .reduce((sum, [, n]) => sum + n, 0);
  lines.push(`mekelle_http_requests_5xx ${fiveXx}`);
  return `${lines.join('\n')}\n`;
}
