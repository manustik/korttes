#!/usr/bin/env bash
set -Eeuo pipefail

umask 077

ENV_FILE="${KORTTES_BACKUP_ENV:-/etc/korttes/backup.env}"
BACKUP_ROOT="${KORTTES_BACKUP_DIR:-/var/backups/korttes}"
RETENTION_DAYS="${KORTTES_BACKUP_RETENTION_DAYS:-14}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STAMP="$(date -u +%Y-%m-%dT%H-%M-%SZ)"
DESTINATION="$BACKUP_ROOT/$STAMP"

if [[ ! -r "$ENV_FILE" ]]; then
  echo "Backup environment file is not readable: $ENV_FILE" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

: "${DIRECT_DATABASE_URL:?DIRECT_DATABASE_URL is required}"
: "${VITE_SUPABASE_URL:?VITE_SUPABASE_URL is required}"
: "${SUPABASE_SECRET_KEY:?SUPABASE_SECRET_KEY is required}"

mkdir -p "$DESTINATION/storage"

docker run --rm -e PGURL="$DIRECT_DATABASE_URL" postgres:17-alpine \
  sh -c 'pg_dump --dbname="$PGURL" --format=custom --no-owner --no-privileges' \
  > "$DESTINATION/database.dump"

if [[ ! -s "$DESTINATION/database.dump" ]]; then
  echo 'Database backup is empty' >&2
  exit 1
fi

docker run --rm \
  -e SUPABASE_URL="$VITE_SUPABASE_URL" \
  -e SUPABASE_SECRET_KEY="$SUPABASE_SECRET_KEY" \
  -v "$SCRIPT_DIR/backup-supabase-storage.mjs:/backup/backup-supabase-storage.mjs:ro" \
  -v "$DESTINATION/storage:/backup/output" \
  node:22-alpine \
  node /backup/backup-supabase-storage.mjs /backup/output

sha256sum "$DESTINATION/database.dump" "$DESTINATION/storage/manifest.json" \
  > "$DESTINATION/SHA256SUMS"

find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -mtime "+$RETENTION_DAYS" -exec rm -rf -- {} +
echo "Backup completed: $DESTINATION"
