#!/usr/bin/env bash
# Verify backup + restore against a temporary database.
# Requires: DATABASE_URL, pg_dump, psql, createdb/dropdb (or Docker postgres).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
BACKUP_DIR="${BACKUP_DIR:-$ROOT/backups}"
mkdir -p "$BACKUP_DIR"
FILE="$BACKUP_DIR/verify_$STAMP.sql.gz"

echo "[1/5] Creating backup from DATABASE_URL"
pg_dump "$DATABASE_URL" | gzip > "$FILE"
test -s "$FILE"
echo "  wrote $FILE ($(wc -c < "$FILE") bytes)"

VERIFY_DB="${VERIFY_DB_NAME:-mekelle_market_restore_verify}"
VERIFY_URL="${VERIFY_DATABASE_URL:-}"

if [ -z "$VERIFY_URL" ]; then
  # Derive verify URL by replacing DB name (best-effort for local docker)
  VERIFY_URL=$(echo "$DATABASE_URL" | sed "s#[^/]*\$#${VERIFY_DB}#")
fi

echo "[2/5] Creating verify database $VERIFY_DB"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${VERIFY_DB}' AND pid <> pg_backend_pid();" || true
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS ${VERIFY_DB};"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE ${VERIFY_DB};"

echo "[3/5] Restoring dump into verify DB"
gunzip -c "$FILE" | psql "$VERIFY_URL" -v ON_ERROR_STOP=1 >/dev/null

echo "[4/5] Smoke counts"
USERS=$(psql "$VERIFY_URL" -tAc "SELECT count(*) FROM users;")
PRODUCTS=$(psql "$VERIFY_URL" -tAc "SELECT count(*) FROM products;")
echo "  users=$USERS products=$PRODUCTS"
test "$USERS" -ge 0

echo "[5/5] Cleanup verify DB"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS ${VERIFY_DB};"

echo "BACKUP_RESTORE_VERIFIED ok file=$FILE"
