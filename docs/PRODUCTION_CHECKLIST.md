# Production Launch Checklist — Mekelle Market

Every item must be verifiable. Check ☐ → ☑ with evidence (command output, screenshot, ticket).

## A. Secrets & Configuration

- [ ] `JWT_SECRET` ≥ 32 random characters; not the example value
- [ ] `DATABASE_URL` uses strong password; not committed
- [ ] `NODE_ENV=production`
- [ ] `ALLOW_DEV_2FA_CODE` unset or `false`
- [ ] `TELEBIRR_SANDBOX=false` (+ real secrets) OR feature disabled
- [ ] `CBE_BIRR_SANDBOX=false` (+ real secrets) OR feature disabled
- [ ] `CHAPA_SANDBOX=false` (+ real secrets) OR feature disabled
- [ ] `CORS_ORIGIN` set to exact production web origins
- [ ] `TRUST_PROXY=true` behind LB
- [ ] Verify boot: API refuses to start with weak JWT in production

**Verify:** `curl -s /health/ready` and review boot logs for config warnings.

## B. Security

- [ ] Suspended user gets 403 on authenticated routes
- [ ] Login response has no `developmentCode` in production
- [ ] Unsigned webhook rejected (401) in production
- [ ] Vendor cannot refund another vendor’s payment
- [ ] `scripts/.phase1-tokens.json` absent
- [ ] `npm audit` reviewed; critical CVEs addressed
- [ ] Reverse proxy TLS 1.2+ terminating HTTPS

**Verify:** `.\scripts\verify-phase10-production.ps1` + security smoke tests.

## C. Data & Backups

- [ ] Initial production migrate completed (`db:migrate`)
- [ ] Seed **not** run on every deploy; demo passwords rotated if seeded once
- [ ] Daily DB backup scheduled (`scripts/backup-db.sh`)
- [ ] Offsite backup copy confirmed
- [ ] Restore drill completed in last 90 days
- [ ] Uploads backup / object storage configured

**Verify:** Restore to staging; row-count smoke.

## D. Health & Observability

- [ ] LB health = `/health/ready`
- [ ] `/metrics` reachable from ops network (not public if preferred)
- [ ] JSON logs collected (CloudWatch / Loki / equivalent)
- [ ] Alert: readiness failing &gt; 2 min
- [ ] Alert: payment queue depth &gt; threshold
- [ ] Alert: p95 latency &gt; SLO

**Verify:** Induce DB stop → ready becomes 503 → alert fires.

## E. Payments

- [ ] COD limits reviewed in `payment_provider_config`
- [ ] Webhook URLs registered with providers
- [ ] Signature secrets match
- [ ] Sandbox end-to-end then cutover
- [ ] Settlement commission rate confirmed

**Verify:** `npm run test:payments` against staging + one live sandbox capture.

## F. CI/CD

- [ ] GitHub Actions green on main
- [ ] Docker images tagged with git SHA
- [ ] Previous image retained for rollback
- [ ] Deploy runbook followed (`docs/RUNBOOKS.md`)

## G. Testing Gates

- [ ] `test:payments` pass
- [ ] `test:notifications` pass
- [ ] `test:marketplace` pass
- [ ] Manual: register → cart → checkout COD → capture
- [ ] Manual: vendor order status update
- [ ] Manual: admin suspend user

## H. Go / No-Go

- [ ] Security report residual risks accepted by owner
- [ ] On-call schedule published
- [ ] Status communication channel ready
- [ ] Production readiness score ≥ 70 with P0 = 0 open

**Sign-off**

| Role | Name | Date |
|------|------|------|
| Engineering | | |
| Security | | |
| Product | | |
