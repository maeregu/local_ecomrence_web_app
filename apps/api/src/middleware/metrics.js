const metrics = {
  requestsTotal: 0,
  requestsByStatus: {},
  latencyMs: [],
  startedAt: Date.now()
};

const MAX_SAMPLES = 1000;

export function metricsMiddleware(req, res, next) {
  const start = Date.now();
  res.on('finish', () => {
    metrics.requestsTotal += 1;
    const bucket = String(res.statusCode);
    metrics.requestsByStatus[bucket] = (metrics.requestsByStatus[bucket] || 0) + 1;
    metrics.latencyMs.push(Date.now() - start);
    if (metrics.latencyMs.length > MAX_SAMPLES) metrics.latencyMs.shift();
  });
  next();
}

export function getInMemoryMetrics() {
  const sorted = [...metrics.latencyMs].sort((a, b) => a - b);
  const p = (q) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : 0);
  return {
    requestsTotal: metrics.requestsTotal,
    requestsByStatus: metrics.requestsByStatus,
    latency: {
      count: sorted.length,
      p50: p(0.5),
      p95: p(0.95),
      p99: p(0.99),
      max: sorted[sorted.length - 1] || 0
    },
    uptimeSeconds: Math.floor((Date.now() - metrics.startedAt) / 1000)
  };
}
