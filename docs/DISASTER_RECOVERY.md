# Disaster Recovery & Backup Strategy — Mekelle Market

## 1. Backup Strategy

### Database (PostgreSQL)

| Item | Policy |
|------|--------|
| Method | `pg_dump` compressed (`scripts/backup-db.sh`) |
| Frequency | Daily (cron 02:00 UTC) + pre-deploy |
| Retention | 14 days local; 30 days offsite (S3/compatible) |
| Verification | Monthly restore to staging; `SELECT count(*)` smoke |

```bash
export DATABASE_URL=postgres://...
export BACKUP_DIR=/var/backups/mekelle
bash scripts/backup-db.sh
```

### Uploads (local disk)

| Item | Policy |
|------|--------|
| Path | `UPLOAD_DIR` / container volume `api-uploads` |
| Backup | Include uploads directory in daily host/rsync backup |
| Restore | `rsync` or restore volume from last good backup |

### Configuration

- Secrets in host env / secret manager (never in image)
- `.env.example` is documentation only — not a backup of secrets

---

## 2. Restore Procedure

### Database restore

```bash
# 1. Stop API writes
docker compose stop api web

# 2. Recreate empty DB (destructive — confirm backup first)
# or restore into staging DB

# 3. Restore
gunzip -c backups/mekelle_market_YYYYMMDD.sql.gz | psql "$DATABASE_URL"

# 4. Migrate if schema behind backup
npm run db:migrate --workspace=@mekelle-market/api

# 5. Start API and verify
docker compose up -d api
curl -sf http://localhost:4000/health/ready
```

### Uploads restore

```bash
rsync -a /offsite/uploads/ ./uploads/
```

### Verification checklist

- [ ] `/health/ready` returns `ready: true`
- [ ] Admin can log in
- [ ] Sample order + payment present
- [ ] Vendor products visible
- [ ] Notification worker heartbeat updates

---

## 3. Disaster Scenarios

| Scenario | RTO | RPO | Response |
|----------|-----|-----|----------|
| API process crash | &lt;5 min | 0 | Container restart; LB health drops unhealthy instances |
| Database failure | 1–4 h | ≤24 h | Promote replica or restore from backup |
| Storage (uploads) loss | 4–24 h | ≤24 h | Restore uploads from backup; products use placeholders until then |
| Payment provider outage | Immediate | 0 | COD remains available; queue retries; status page |
| Notification provider outage | Immediate | 0 | In-app still works; email/SMS retries via worker |
| Bad deploy | &lt;30 min | 0 | Roll back image tag; reverse migration only if needed |
| Credential leak | Immediate | 0 | Rotate JWT_SECRET + gateway secrets; revoke sessions |

---

## 4. Rollback Strategy

1. Keep previous Docker image digest tagged `previous`
2. Deploy new revision with health gate (`/health/ready`)
3. On failure: `docker compose up -d --no-deps api` with previous tag
4. DB migrations must be **backward compatible** for one release (expand/contract)
5. Never seed production as part of deploy

---

## 5. Communication

- Incident commander → engineering lead  
- Customer status: payments delayed / browsing available  
- Log evidence: structured JSON logs with `requestId` / `correlationId`
