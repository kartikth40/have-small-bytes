#!/usr/bin/env bash
# Sends an operational alert by email through the Resend REST API (D-7). Requirements 16.4, 17.5.
#
# Usage: alert.sh SUBJECT [BODY]            (BODY defaults to stdin when omitted and stdin is a pipe)
# Env file: ENV_FILE (default /opt/hsb/shared/.env), read without sourcing, never printed.
# Needs in the env file: RESEND_API_KEY, EMAIL_FROM (sender address, postponed by OI-3), ALERT_EMAIL_TO.
#
# Every call is first appended to ALERT_LOG (default /opt/hsb/shared/alerts.log), so an alert is never
# lost when email is not configured. When Resend is not configured the script prints a clear message
# to stderr and exits 3 (after logging). Exit codes: 0 sent, 2 usage or env file error, 3 not
# configured, 4 send failed.
set -euo pipefail

ENV_FILE="${ENV_FILE:-/opt/hsb/shared/.env}"
ALERT_LOG="${ALERT_LOG:-/opt/hsb/shared/alerts.log}"
TIMEOUT_SECONDS=15

subject="${1:-}"
if [[ -z "$subject" ]]; then
  echo "alert: usage: alert.sh SUBJECT [BODY]" >&2
  exit 2
fi
if [[ $# -ge 2 ]]; then
  body="$2"
elif [[ ! -t 0 ]]; then
  body="$(cat)"
else
  body=""
fi

# Last VAR= line wins; strip CR, optional "export ", and one pair of surrounding quotes.
env_get() {
  local name="$1" value
  value="$(grep -E "^[[:space:]]*(export[[:space:]]+)?${name}=" "$ENV_FILE" 2>/dev/null | tail -n 1 | cut -d= -f2- | tr -d '\r' || true)"
  if [[ "$value" == \"*\" || "$value" == \'*\' ]]; then
    value="${value:1:${#value}-2}"
  fi
  printf '%s' "$value"
}

json_escape() {
  local s="$1"
  s="${s//\\/\\\\}"
  s="${s//\"/\\\"}"
  s="${s//$'\t'/\\t}"
  s="${s//$'\r'/}"
  s="${s//$'\n'/\\n}"
  printf '%s' "$s"
}

timestamp="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

# Local log first. Never write secrets: only subject and body supplied by the caller.
mkdir -p "$(dirname "$ALERT_LOG")" 2>/dev/null || true
{
  printf '%s ALERT %s\n' "$timestamp" "$subject"
  if [[ -n "$body" ]]; then printf '%s\n' "$body" | sed 's/^/    /'; fi
} >>"$ALERT_LOG" 2>/dev/null || echo "alert: cannot write $ALERT_LOG" >&2

if [[ ! -r "$ENV_FILE" ]]; then
  echo "alert: env file not readable: $ENV_FILE (alert logged to $ALERT_LOG only)" >&2
  exit 2
fi

api_key="$(env_get RESEND_API_KEY)"
from="$(env_get EMAIL_FROM)"
to="$(env_get ALERT_EMAIL_TO)"
transport="$(env_get EMAIL_TRANSPORT)"

missing=()
[[ -z "$api_key" ]] && missing+=(RESEND_API_KEY)
[[ -z "$from" ]] && missing+=(EMAIL_FROM)
[[ -z "$to" ]] && missing+=(ALERT_EMAIL_TO)
if [[ ${#missing[@]} -gt 0 ]]; then
  echo "alert: email NOT sent. Resend is not configured (missing in $ENV_FILE: ${missing[*]}). The sender address is postponed (OI-3). Alert logged to $ALERT_LOG" >&2
  unset api_key
  exit 3
fi
if [[ "$transport" == "console" ]]; then
  echo "alert: email NOT sent. EMAIL_TRANSPORT=console in $ENV_FILE. Alert logged to $ALERT_LOG" >&2
  unset api_key
  exit 3
fi

payload="$(printf '{"from":"%s","to":["%s"],"subject":"%s","text":"%s"}' \
  "$(json_escape "$from")" "$(json_escape "$to")" "$(json_escape "[HSB] $subject")" "$(json_escape "$body")")"

# The Authorization header goes through stdin (-H @-) so the key is not visible in the process list.
http_code="$(printf 'Authorization: Bearer %s\nContent-Type: application/json\n' "$api_key" |
  curl -sS --max-time "$TIMEOUT_SECONDS" -o /dev/null -w '%{http_code}' \
    -H @- -X POST --data-binary "$payload" https://api.resend.com/emails || true)"
unset api_key

if [[ "$http_code" != 2* ]]; then
  echo "alert: Resend request failed (HTTP ${http_code:-none}). Alert logged to $ALERT_LOG" >&2
  exit 4
fi
