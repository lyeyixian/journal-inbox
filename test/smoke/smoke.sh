#!/usr/bin/env bash
# Builds the image, starts it the way Compose does on the server, checks health,
# posts one event and looks for it in the container log. Proves the wiring.
set -euo pipefail
cd "$(dirname "$0")/../.."

export SMOKE_PORT="${SMOKE_PORT:-18080}"
export SMOKE_MCP_PORT="${SMOKE_MCP_PORT:-18081}"
# Stands in for the journal panel's folder. The container's user must be able to read it.
LAST_SAVE_DIR="$(mktemp -d)"
export LAST_SAVE_DIR
chmod 755 "$LAST_SAVE_DIR"

compose() {
  docker compose -p journal-inbox-smoke -f compose.yaml -f test/smoke/compose.smoke.yaml "$@"
}
cleanup() {
  compose down --volumes --remove-orphans >/dev/null 2>&1 || true
  rm -rf "$LAST_SAVE_DIR"
}
trap cleanup EXIT

echo "building and starting"
compose up -d --build --wait --wait-timeout 60

echo "checking health"
health="$(curl -fsS "http://127.0.0.1:$SMOKE_PORT/health")"
grep -q '"status":"ok"' <<<"$health"

due() {
  curl -fsS -X POST "http://127.0.0.1:$SMOKE_MCP_PORT/mcp" \
    -H 'content-type: application/json' \
    -H 'accept: application/json, text/event-stream' \
    -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"reminder_due","arguments":{}}}'
}

# smoke.env sets every time to 00:00, so a reminder is due until something is saved.
echo "asking if a reminder is due"
grep -q 'set_time' <<<"$(due)"

echo "noting a save"
printf '{"savedAt":"%s"}' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" >"$LAST_SAVE_DIR/last-save.json"
grep -q '"text":"\[\]"' <<<"$(due)"

echo "posting an event"
curl -fsS -X POST "http://127.0.0.1:$SMOKE_PORT/events" \
  -H 'content-type: application/json' \
  -H 'x-event-secret: smoke-secret' \
  -d '{"name":"smoke_test"}' >/dev/null

echo "looking for it in the log"
for _ in $(seq 1 20); do
  if compose logs journal-inbox | grep -q 'event smoke_test logged'; then
    echo "smoke test passed"
    exit 0
  fi
  sleep 0.5
done
echo "event never showed up in the log" >&2
compose logs journal-inbox >&2
exit 1
