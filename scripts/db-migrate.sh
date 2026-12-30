#!/usr/bin/env bash
# HOSTELOS — apply Postgres bootstrap + pending SQL migrations to the configured
# database (Neon DATABASE_URL or any PostgreSQL connection string).
# Usage: DATABASE_URL=postgres://... bash scripts/db-migrate.sh
# Prefers DATABASE_URL_UNPOOLED (direct Neon endpoint) over DATABASE_URL
# (PgBouncer pooler) because DDL + transaction-scoped migrations are more
# reliable on a direct connection; falls back to TEST_DATABASE_URL for local runs.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DB_URL="${DATABASE_URL_UNPOOLED:-${DATABASE_URL:-${TEST_DATABASE_URL:-}}}"

if [ -z "$DB_URL" ]; then
  echo "FAIL: DATABASE_URL_UNPOOLED, DATABASE_URL or TEST_DATABASE_URL is not set" >&2
  exit 1
fi
if ! command -v psql >/dev/null 2>&1; then
  echo "FAIL: psql is required to run migrations" >&2
  exit 1
fi

echo "== Applying bootstrap (auth schema, roles, ledger) =="
psql "$DB_URL" -v ON_ERROR_STOP=1 -X -q -f "$ROOT_DIR/db/bootstrap.sql"

shopt -s nullglob
for file in "$ROOT_DIR"/db/migrations/*.sql; do
  version="$(basename "$file")"
  applied="$(psql "$DB_URL" -v ON_ERROR_STOP=1 -X -q -tA -c "select 1 from public.schema_migrations where version = '$version'")"
  if [ "$applied" = "1" ]; then
    echo "SKIP  $version (already applied)"
    continue
  fi
  echo "APPLY $version"
  psql "$DB_URL" -v ON_ERROR_STOP=1 -X -q --single-transaction -f "$file"
  psql "$DB_URL" -v ON_ERROR_STOP=1 -X -q -c "insert into public.schema_migrations (version) values ('$version')"
done
echo "Migrations up to date."
