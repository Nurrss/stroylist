#!/usr/bin/env bash
# Daily PostgreSQL backup. Cron (as root on the VPS):
#   15 3 * * * /opt/stroylist/infra/backup.sh >> /var/log/stroylist-backup.log 2>&1
# Copies are also pushed to a second server in Kazakhstan (BACKUP_REMOTE, rsync over ssh).
set -euo pipefail

cd "$(dirname "$0")"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/stroylist}"
KEEP_DAYS="${KEEP_DAYS:-14}"
BACKUP_REMOTE="${BACKUP_REMOTE:-}"   # e.g. backup@10.0.0.5:/srv/backups/stroylist

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
file="$BACKUP_DIR/stroylist-$(date -u +%Y-%m-%dT%H%M%SZ).sql.gz"

docker compose exec -T db pg_dump -U stroylist -d stroylist --no-owner --clean --if-exists | gzip -9 > "$file.tmp"
mv "$file.tmp" "$file"
chmod 600 "$file"
echo "$(date -Is) backup ok: $file ($(du -h "$file" | cut -f1))"

find "$BACKUP_DIR" -name 'stroylist-*.sql.gz' -mtime +"$KEEP_DAYS" -delete

if [ -n "$BACKUP_REMOTE" ]; then
  rsync -a --chmod=F600 "$file" "$BACKUP_REMOTE/"
  echo "$(date -Is) copied to $BACKUP_REMOTE"
fi

# Restore:  gunzip -c FILE.sql.gz | docker compose exec -T db psql -U stroylist -d stroylist
