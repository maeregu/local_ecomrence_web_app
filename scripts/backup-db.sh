#!/usr/bin/env bash
# Database backup — run on host/cron. Requires DATABASE_URL.
set -euo pipefail
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
OUT_DIR=${BACKUP_DIR:-./backups}
mkdir -p "$OUT_DIR"
FILE="$OUT_DIR/mekelle_market_$STAMP.sql.gz"
echo "Backing up to $FILE"
pg_dump "$DATABASE_URL" | gzip > "$FILE"
# Keep last 14 days
find "$OUT_DIR" -name 'mekelle_market_*.sql.gz' -mtime +14 -delete
echo "Backup complete: $FILE"
ls -lh "$FILE"
