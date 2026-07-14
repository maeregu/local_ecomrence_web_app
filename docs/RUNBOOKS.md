# Operational Runbooks — Mekelle Market

## Index

1. [Deploy API](#1-deploy-api)
2. [Database migration](#2-database-migration)
3. [Failed payments / webhooks](#3-failed-payments--webhooks)
4. [Suspended user cannot log in](#4-suspended-user-cannot-log-in)
5. [High API latency](#5-high-api-latency)
6. [Worker backlog](#6-worker-backlog)
7. [Rotate secrets](#7-rotate-secrets)
8. [Incident response](#8-incident-response)

---

## 1. Deploy API

```bash
docker compose build api
docker compose up -d api
curl -sf https://api.example.com/health/ready
```

Gate: readiness must report `database.status=up`.

Rollback: redeploy previous image tag.

---

## 2. Database migration

```bash
npm run db:migrate --workspace=@mekelle-market/api
```

- Migrations are idempotent (`IF NOT EXISTS`)
- Take backup before production migrate (`scripts/backup-db.sh`)
- Verify with `/health/ready`

---

## 3. Failed payments / webhooks

1. Check `/metrics` → `paymentQueueDepth`
2. Inspect `payment_webhook_logs` for `rejected` / `failed`
3. Confirm webhook secrets match provider dashboard
4. Replay safe: providers retry; or `POST /api/payments/:id/verify` as admin
5. COD unaffected during digital outage

---

## 4. Suspended user cannot log in

Expected: `403 Account suspended`  
Clear: Admin portal → Users → unsuspend  
Sessions: revoked on suspend when implemented; otherwise wait for JWT expiry (7d) or revoke `user_sessions`

---

## 5. High API latency

1. `/metrics` → `http.latency.p95`
2. `/health/ready` → `database.latencyMs`
3. Check N+1: product listing, order detail
4. Scale API replicas behind LB
5. Add read replica for heavy report queries (admin)

---

## 6. Worker backlog

Workers: notifications + payments every 60s (env configurable)

```bash
# Force markers via health after interval
curl localhost:4000/health/ready | jq .checks.workers
```

If stale: restart API container; check DB connectivity; check poison messages in `payment_webhook_queue` (`attempts >= max_attempts`).

---

## 7. Rotate secrets

1. Generate new `JWT_SECRET` (≥32 chars)
2. Deploy API with new secret → **all sessions invalidate**
3. Rotate payment webhook secrets in provider console + env atomically
4. Update secret manager; remove old versions after soak

---

## 8. Incident response

1. Detect (health / metrics / alerts)
2. Triage (customer impact, payment vs browse)
3. Mitigate (rollback, disable provider, enable COD-only messaging)
4. Capture `requestId` from user error response
5. Postmortem within 48h

Security incidents: follow `docs/SECURITY_REPORT.md` residual controls + rotate secrets.
