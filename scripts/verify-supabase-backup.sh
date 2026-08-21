#!/usr/bin/env bash
set -Eeuo pipefail

BACKUP_ROOT="${KORTTES_BACKUP_DIR:-/var/backups/korttes}"
BACKUP_PATH="${1:-$(ls -1dt "$BACKUP_ROOT"/* 2>/dev/null | head -n 1)}"

if [[ -z "$BACKUP_PATH" || ! -d "$BACKUP_PATH" ]]; then
  echo "Backup directory not found: ${BACKUP_PATH:-<empty>}" >&2
  exit 1
fi

for file in database.dump storage/manifest.json SHA256SUMS; do
  if [[ ! -f "$BACKUP_PATH/$file" ]]; then
    echo "Missing backup file: $BACKUP_PATH/$file" >&2
    exit 1
  fi
done

(
  cd "$BACKUP_PATH"
  sha256sum -c SHA256SUMS
)

docker run --rm -v "$BACKUP_PATH:/backup:ro" postgres:17-alpine \
  pg_restore --list /backup/database.dump >/dev/null

CONTAINER="korttes-restore-check-$$"
cleanup() {
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker run -d \
  --name "$CONTAINER" \
  -e POSTGRES_PASSWORD=restore-check \
  -v "$BACKUP_PATH:/backup:ro" \
  postgres:17-alpine >/dev/null

ready=false
for _ in $(seq 1 30); do
  if docker exec "$CONTAINER" pg_isready -U postgres >/dev/null 2>&1; then
    # The official image briefly starts a bootstrap server and restarts it.
    # Require a second successful probe so createdb cannot hit that restart.
    sleep 1
    if docker exec "$CONTAINER" pg_isready -U postgres >/dev/null 2>&1; then
      ready=true
      break
    fi
  fi
  sleep 1
done
if [[ "$ready" != true ]]; then
  echo 'Temporary PostgreSQL did not become ready' >&2
  exit 1
fi

docker exec "$CONTAINER" createdb -U postgres korttes_restore
# The booking overlap exclusion constraint uses UUID equality inside GiST.
docker exec "$CONTAINER" psql -U postgres -d korttes_restore \
  -c 'CREATE EXTENSION IF NOT EXISTS btree_gist;' >/dev/null
docker exec "$CONTAINER" pg_restore \
  --exit-on-error \
  --no-owner \
  --no-privileges \
  --schema=public \
  -U postgres \
  -d korttes_restore \
  /backup/database.dump

docker exec "$CONTAINER" psql -U postgres -d korttes_restore -Atc \
  "SELECT 'salons=' || count(*) FROM public.salons
   UNION ALL SELECT 'customers=' || count(*) FROM public.customers
   UNION ALL SELECT 'bookings=' || count(*) FROM public.bookings
   UNION ALL SELECT 'payments=' || count(*) FROM public.payments
   UNION ALL
   SELECT 'rls_tables=' || count(*)
   FROM pg_class c
   JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity;"

echo "Backup restore check passed: $BACKUP_PATH"
