#!/usr/bin/env bash
# Runs the Payload job queue (scheduled publish, cleanup tasks). Requirements 4.5, 4.6, 4.8, 4.9.
#
# Cron entry (every 60 seconds):
#   * * * * * /opt/hsb/shared/bin/run-jobs.sh
#
# Usage: run-jobs.sh [ENV_FILE]   (default /opt/hsb/shared/.env)
#
# Reads CRON_SECRET from ENV_FILE without sourcing the file and never prints it. The header is
# passed to curl on stdin (-H @-), so the secret does not appear in the process list.
# Endpoints (Payload 3.94.1, payload/dist/queues/endpoints): GET /api/payload-jobs/handle-schedules
# then GET /api/payload-jobs/run. Exit status is non-zero if either call fails.
set -euo pipefail

ENV_FILE="${1:-/opt/hsb/shared/.env}"
BASE_URL="http://127.0.0.1:3001/api/payload-jobs"
TIMEOUT_SECONDS=50

if [[ ! -r "$ENV_FILE" ]]; then
  echo "run-jobs: env file not readable: $ENV_FILE" >&2
  exit 2
fi

# Last CRON_SECRET= line wins; strip CR, optional "export ", and one pair of surrounding quotes.
secret="$(grep -E '^[[:space:]]*(export[[:space:]]+)?CRON_SECRET=' "$ENV_FILE" | tail -n 1 | cut -d= -f2- | tr -d '\r' || true)"
if [[ "$secret" == \"*\" || "$secret" == \'*\' ]]; then
  secret="${secret:1:${#secret}-2}"
fi
if [[ -z "$secret" ]]; then
  echo "run-jobs: CRON_SECRET is missing or empty in $ENV_FILE" >&2
  exit 2
fi

call() {
  local path="$1"
  printf 'x-cron-secret: %s\n' "$secret" |
    curl -fsS --max-time "$TIMEOUT_SECONDS" -o /dev/null -H @- "$BASE_URL$path"
}

status=0
if ! call /handle-schedules; then
  echo "run-jobs: handle-schedules failed" >&2
  status=1
fi
# Run the queue even if scheduling failed, so already-queued scheduled publishes still happen.
if ! call /run; then
  echo "run-jobs: run failed" >&2
  status=1
fi

unset secret
exit "$status"
