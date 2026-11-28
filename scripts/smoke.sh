#!/bin/sh
# Smoke test for the database-diagram-webapp production stack.
#
# Verifies, using only lightweight open-source tooling (curl), that the stack
# started by `docker compose up` is healthy end to end:
#
#   1. Frontend application root returns HTTP 200.
#   2. Backend exposes POST /api/test-connection (performs a real PostgreSQL
#      connection, so a 200 also proves PostgreSQL is reachable and accepting
#      connections).
#   3. Backend exposes POST /api/read-schema.
#   4. Backend exposes POST /api/apply-schema (non-destructive probe: the
#      request is sent without confirmation, so no schema is modified).
#
# Exits non-zero as soon as any check fails, so `docker compose run --rm smoke`
# (and the smoke service started by `docker compose up`) reports failure.
set -eu

echo "[smoke] 1/4 frontend application root -> HTTP 200"
curl --fail --silent --show-error \
  --retry 15 --retry-delay 1 --retry-connrefused \
  http://frontend:8080/ > /dev/null
echo "[smoke]   frontend root OK"

echo "[smoke] 2/4 backend test-connection (connects to PostgreSQL)"
curl --fail --silent --show-error \
  --header 'Content-Type: application/json' \
  --data '{"host":"postgres","port":5432,"database":"diagrams","user":"postgres","password":"'"$PGPASSWORD"'"}' \
  http://backend:3000/api/test-connection > /dev/null
echo "[smoke]   test-connection OK (PostgreSQL reachable and accepting connections)"

echo "[smoke] 3/4 backend read-schema"
curl --fail --silent --show-error \
  --header 'Content-Type: application/json' \
  --data '{"host":"postgres","port":5432,"database":"diagrams","user":"postgres","password":"'"$PGPASSWORD"'","schema":"public"}' \
  http://backend:3000/api/read-schema > /dev/null
echo "[smoke]   read-schema OK"

echo "[smoke] 4/4 backend apply-schema exposed (non-destructive probe, no confirm)"
code=$(curl --silent --show-error \
  --output /dev/null --write-out '%{http_code}' \
  --header 'Content-Type: application/json' \
  --data '{"host":"postgres","port":5432,"database":"diagrams","user":"postgres","password":"'"$PGPASSWORD"'","schema":"public","ddl":"","confirm":false}' \
  http://backend:3000/api/apply-schema)
case "$code" in
  2??|400) echo "[smoke]   apply-schema exposed (HTTP $code)";;
  *) echo "[smoke]   apply-schema unexpected HTTP $code" >&2; exit 1;;
esac

echo "[smoke] all checks passed"
exit 0
