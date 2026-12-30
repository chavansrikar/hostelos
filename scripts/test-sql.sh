#!/usr/bin/env bash
# HOSTELOS — SQL/RLS test runner on real PostgreSQL 17.
# Usage: bash scripts/test-sql.sh (or npm run test:sql)
# If TEST_DATABASE_URL is set, uses that PostgreSQL (schemas are reset).
# Otherwise starts a fresh postgres:17-alpine Docker container and removes it on exit.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MIGRATIONS_DIR="$ROOT_DIR/db/migrations"
TESTS_DIR="$ROOT_DIR/db/tests"

CONTAINER_NAME=""
DOCKER_PORT=""
PSQL_MODE=""

pass_count=0
fail_count=0
declare -a RESULTS=()

run_psql() {
  local file="$1"
  if [ "$PSQL_MODE" = "docker" ]; then
    docker exec -i "$CONTAINER_NAME" psql -U postgres -d hostelos_test -v ON_ERROR_STOP=1 -X -q < "$file"
  else
    psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -X -q < "$file"
  fi
}

run_psql_cmd() {
  local sql="$1"
  if [ "$PSQL_MODE" = "docker" ]; then
    docker exec -i "$CONTAINER_NAME" psql -U postgres -d hostelos_test -v ON_ERROR_STOP=1 -X -q -c "$sql"
  else
    psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -X -q -c "$sql"
  fi
}

cleanup() {
  if [ -n "$CONTAINER_NAME" ]; then
    docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

if [ -n "${TEST_DATABASE_URL:-}" ]; then
  PSQL_MODE="external"
  echo "Using external PostgreSQL via TEST_DATABASE_URL"
  if ! psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -X -q -c "select 1" >/dev/null 2>&1; then
    echo "FAIL: cannot connect to TEST_DATABASE_URL" >&2
    exit 1
  fi
  echo "Resetting public/private/auth schemas..."
  psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -X -q -c \
    "drop schema if exists public cascade; drop schema if exists private cascade; drop schema if exists auth cascade; create schema public; grant usage on schema public to public;" >/dev/null
else
  PSQL_MODE="docker"
  if ! docker image inspect postgres:17-alpine >/dev/null 2>&1; then
    echo "FAIL: docker image postgres:17-alpine is not available locally" >&2
    exit 1
  fi

  # Pick a free localhost port in a high range.
  for _ in $(seq 1 50); do
    candidate=$(( (RANDOM % 10000) + 45000 ))
    if ! (exec 3<>"/dev/tcp/127.0.0.1/$candidate") 2>/dev/null; then
      DOCKER_PORT="$candidate"
      break
    fi
  done
  if [ -z "$DOCKER_PORT" ]; then
    echo "FAIL: could not find a free port" >&2
    exit 1
  fi

  CONTAINER_NAME="hostelos-pg-test-$$-$RANDOM"
  echo "Starting postgres:17-alpine container $CONTAINER_NAME on port $DOCKER_PORT..."
  docker run -d --rm --name "$CONTAINER_NAME" \
    -e POSTGRES_PASSWORD=postgres \
    -e POSTGRES_DB=hostelos_test \
    -p "127.0.0.1:${DOCKER_PORT}:5432" \
    postgres:17-alpine >/dev/null

  ready=0
  for _ in $(seq 1 120); do
    if docker exec "$CONTAINER_NAME" psql -U postgres -d hostelos_test -X -q -c 'select 1' >/dev/null 2>&1; then
      ready=1
      break
    fi
    sleep 0.5
  done
  if [ "$ready" -ne 1 ]; then
    echo "FAIL: PostgreSQL container did not become ready" >&2
    docker logs "$CONTAINER_NAME" >&2 || true
    exit 1
  fi
fi

run_step() {
  local label="$1"
  local file="$2"
  if [ ! -f "$file" ]; then
    echo "FAIL  $label — missing file: $file"
    RESULTS+=("FAIL  $label (missing file)")
    fail_count=$((fail_count + 1))
    return 1
  fi
  local out
  if out=$(run_psql "$file" 2>&1); then
    echo "PASS  $label"
    RESULTS+=("PASS  $label")
    pass_count=$((pass_count + 1))
    return 0
  else
    echo "FAIL  $label"
    printf '%s\n' "$out" | sed 's/^/      /'
    RESULTS+=("FAIL  $label")
    fail_count=$((fail_count + 1))
    return 1
  fi
}

echo "== Applying auth shim and migrations =="
setup_failed=0
run_step "00_auth_shim.sql" "$TESTS_DIR/00_auth_shim.sql" || setup_failed=1
if [ "$setup_failed" -eq 0 ]; then
  run_step "0001_schema.sql" "$MIGRATIONS_DIR/0001_schema.sql" || setup_failed=1
fi
if [ "$setup_failed" -eq 0 ]; then
  run_step "0002_functions.sql" "$MIGRATIONS_DIR/0002_functions.sql" || setup_failed=1
fi
if [ "$setup_failed" -eq 0 ]; then
  run_step "0003_rls.sql" "$MIGRATIONS_DIR/0003_rls.sql" || setup_failed=1
fi
if [ "$setup_failed" -eq 0 ]; then
  run_step "0004_geofence_emergency.sql" "$MIGRATIONS_DIR/0004_geofence_emergency.sql" || setup_failed=1
fi
if [ "$setup_failed" -eq 0 ]; then
  run_step "0005_platform.sql" "$MIGRATIONS_DIR/0005_platform.sql" || setup_failed=1
fi
if [ "$setup_failed" -eq 0 ]; then
  run_step "0006_rpc_parity.sql" "$MIGRATIONS_DIR/0006_rpc_parity.sql" || setup_failed=1
fi
if [ "$setup_failed" -eq 0 ]; then
  run_step "0007_correction_keys.sql" "$MIGRATIONS_DIR/0007_correction_keys.sql" || setup_failed=1
fi
if [ "$setup_failed" -eq 0 ]; then
  run_step "0008_monitor_role.sql" "$MIGRATIONS_DIR/0008_monitor_role.sql" || setup_failed=1
fi
if [ "$setup_failed" -eq 0 ]; then
  run_step "0009_profile_avatar.sql" "$MIGRATIONS_DIR/0009_profile_avatar.sql" || setup_failed=1
fi
if [ "$setup_failed" -eq 0 ]; then
  run_step "0010_issue_reports.sql" "$MIGRATIONS_DIR/0010_issue_reports.sql" || setup_failed=1
fi
if [ "$setup_failed" -eq 0 ]; then
  run_step "0011_feedback_updates.sql" "$MIGRATIONS_DIR/0011_feedback_updates.sql" || setup_failed=1
fi
if [ "$setup_failed" -eq 0 ]; then
  run_step "0012_integration_api.sql" "$MIGRATIONS_DIR/0012_integration_api.sql" || setup_failed=1
fi
if [ "$setup_failed" -eq 0 ]; then
  run_step "0013_correction_field.sql" "$MIGRATIONS_DIR/0013_correction_field.sql" || setup_failed=1
fi
if [ "$setup_failed" -eq 0 ]; then
  run_step "0014_assistant_monitor.sql" "$MIGRATIONS_DIR/0014_assistant_monitor.sql" || setup_failed=1
fi
if [ "$setup_failed" -eq 0 ]; then
  run_step "0015_modules.sql" "$MIGRATIONS_DIR/0015_modules.sql" || setup_failed=1
fi
if [ "$setup_failed" -eq 0 ]; then
  run_step "0016_group_exit_requests.sql" "$MIGRATIONS_DIR/0016_group_exit_requests.sql" || setup_failed=1
fi
if [ "$setup_failed" -eq 0 ]; then
  run_step "0017_rate_limits.sql" "$MIGRATIONS_DIR/0017_rate_limits.sql" || setup_failed=1
fi
if [ "$setup_failed" -eq 0 ]; then
  run_step "0018_issue_screenshots_followups.sql" "$MIGRATIONS_DIR/0018_issue_screenshots_followups.sql" || setup_failed=1
fi

if [ "$setup_failed" -eq 0 ]; then
  echo "== Running SQL assertion suites =="
  for t in 01_schema.sql 02_workflow.sql 03_rls_isolation.sql 04_concurrency_authz.sql 05_append_only_audit.sql 06_corrections.sql 07_geofence_emergency.sql 08_profile_avatar.sql 09_issue_reports.sql 10_feedback_updates.sql 11_integration_api.sql 12_correction_field.sql 13_assistant_monitor.sql 14_modules.sql 15_group_exit_requests.sql 16_rate_limits.sql 17_issue_screenshots_followups.sql; do
    # Each suite is independent; RLS/assertion failures must not stop later suites from reporting.
    run_step "$t" "$TESTS_DIR/$t" || true
  done
else
  echo "Setup failed; skipping test suites."
fi

echo ""
echo "================ SQL TEST SUMMARY ================"
for r in "${RESULTS[@]}"; do
  echo "  $r"
done
echo "--------------------------------------------------"
echo "  passed: $pass_count   failed: $fail_count"
echo "=================================================="

if [ "$fail_count" -ne 0 ] || [ "$setup_failed" -ne 0 ]; then
  exit 1
fi
exit 0
