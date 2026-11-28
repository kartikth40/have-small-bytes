#!/usr/bin/env bash
# Appends one timestamped trend entry every 15 minutes (Requirement 17.3) and checks free disk
# space against MIN_FREE_DISK_BYTES (Requirement 5.14). Trigger rule 17.5 is read from trend.log.
#
# Usage: trend.sh [ENV_FILE]   (default /opt/hsb/shared/.env)
# Env file: MEDIA_DIR (required), MIN_FREE_DISK_BYTES (optional, default 2147483648).
# Optional process env: TREND_LOG (default /opt/hsb/shared/trend.log), ALERT_SCRIPT
# (default: alert.sh next to this script), PM2_BIN (default pm2).
# Cron runs with a minimal PATH: set PATH in the crontab so pm2 (installed through nvm for hsb) is found.
set -euo pipefail

ENV_FILE="${1:-/opt/hsb/shared/.env}"
TREND_LOG="${TREND_LOG:-/opt/hsb/shared/trend.log}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ALERT_SCRIPT="${ALERT_SCRIPT:-$SCRIPT_DIR/alert.sh}"
PM2_BIN="${PM2_BIN:-pm2}"
DEFAULT_MIN_FREE_DISK_BYTES=2147483648

if [[ ! -r "$ENV_FILE" ]]; then
  echo "trend: env file not readable: $ENV_FILE" >&2
  exit 2
fi

env_get() {
  local name="$1" value
  value="$(grep -E "^[[:space:]]*(export[[:space:]]+)?${name}=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- | tr -d '\r' || true)"
  if [[ "$value" == \"*\" || "$value" == \'*\' ]]; then
    value="${value:1:${#value}-2}"
  fi
  printf '%s' "$value"
}

media_dir="$(env_get MEDIA_DIR)"
min_free="$(env_get MIN_FREE_DISK_BYTES)"
[[ -z "$min_free" ]] && min_free="$DEFAULT_MIN_FREE_DISK_BYTES"
if [[ ! "$min_free" =~ ^[0-9]+$ ]]; then
  echo "trend: MIN_FREE_DISK_BYTES is not a number" >&2
  exit 2
fi
if [[ -z "$media_dir" || ! -d "$media_dir" ]]; then
  echo "trend: MEDIA_DIR is missing or not a directory" >&2
  exit 2
fi

# Free bytes of the filesystem holding MEDIA_DIR (available to non-root users).
free_bytes="$(df -B1 --output=avail "$media_dir" | tail -n 1 | tr -d ' ')"

pm2_summary="pm2 unavailable"
if command -v "$PM2_BIN" >/dev/null 2>&1; then
  # The `pm2 list` table has the columns name, status, restarts (↺) and mem. This runs under
  # the hsb user, so only hsb's PM2 daemon is shown.
  pm2_summary="$("$PM2_BIN" list --no-color 2>/dev/null || echo 'pm2 list failed')"
fi

timestamp="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
mkdir -p "$(dirname "$TREND_LOG")"
{
  echo "=== $timestamp ==="
  echo "--- free -m"
  free -m
  echo "--- media filesystem free bytes ($media_dir): $free_bytes (minimum $min_free)"
  echo "--- pm2 (name, status, restarts, memory)"
  printf '%s\n' "$pm2_summary"
  echo
} >>"$TREND_LOG"

if (( free_bytes < min_free )); then
  msg="Free disk space on the media filesystem is $free_bytes bytes, below MIN_FREE_DISK_BYTES ($min_free). Uploads are refused until space is freed."
  echo "trend: $msg" >&2
  "$ALERT_SCRIPT" "Low disk space" "$msg" || echo "trend: alert could not be sent (see alert.sh output)" >&2
fi
