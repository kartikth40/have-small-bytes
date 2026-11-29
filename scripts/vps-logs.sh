#!/usr/bin/env bash
# Reads the blog's logs on the VPS over SSH (host alias `kt-vps` from ~/.ssh/config).
# Read-only: tail and grep only, nothing on the server is changed.
#
#   npm run logs                     last 100 lines, app output and errors merged by time
#   npm run logs -- 300              last 300 lines
#   npm run logs:err                 last 100 error lines (npm run logs:err -- 300)
#   npm run logs:follow              live stream (Ctrl+C to stop)
#   npm run logs:grep -- forgot      matching lines from all app logs (case-insensitive regex)
#   npm run logs:grep -- "email|resend" 500
#   npm run logs:nginx               last 50 requests (npm run logs:nginx -- 200)
#   npm run logs:jobs                last 50 lines of the cron logs (jobs, trend, backup)
#   npm run logs:status              PM2 process state, restarts and memory
#
# PM2 runs one process, hsb-web (ops/pm2/ecosystem.config.cjs). Its logs are rotated by
# pm2-logrotate (10 MB, 7 compressed files); grep also reads the rotated .gz files.
set -euo pipefail

HOST="${VPS_HOST:-kt-vps}"
LOGS=/opt/hsb/shared/logs
# PM2 appends the process id to the configured names: hsb-web.out-0.log, hsb-web.err-0.log.
# The globs match both forms (and stay unexpanded locally: they are expanded on the server).
# Rotated copies end in .log.gz and are read only by `grep`.
APP_OUT="$LOGS/hsb-web.out*.log"
APP_ERR="$LOGS/hsb-web.err*.log"

cmd="${1:-app}"
shift || true

lines() {
  local n="${1:-$2}"
  [[ "$n" =~ ^[0-9]{1,6}$ ]] || { echo "line count must be a number, got: $n" >&2; exit 2; }
  echo "$n"
}

run() {
  # The remote command is built from fixed text and validated numbers; a grep pattern is quoted
  # with printf %q so it reaches the server as one argument.
  ssh "$HOST" "$1"
}

case "$cmd" in
  app)
    n=$(lines "${1:-}" 100)
    # `time: true` in the PM2 config prefixes every line with a timestamp, so sort merges both files.
    run "tail -n $n $APP_OUT $APP_ERR 2>/dev/null | grep -v '^==> ' | sort -s -k1,1 | tail -n $n"
    ;;
  err)
    n=$(lines "${1:-}" 100)
    run "tail -n $n $APP_ERR"
    ;;
  follow)
    run "tail -n 20 -F $APP_OUT $APP_ERR"
    ;;
  grep)
    pattern="${1:-}"
    [[ -n "$pattern" ]] || { echo "usage: npm run logs:grep -- <pattern> [lines]" >&2; exit 2; }
    n=$(lines "${2:-}" 200)
    quoted=$(printf '%q' "$pattern")
    run "{ zcat -f $LOGS/hsb-web.out*.log* $LOGS/hsb-web.err*.log* 2>/dev/null; } | grep -iE -- $quoted | sort -s -k1,1 | tail -n $n"
    ;;
  nginx)
    n=$(lines "${1:-}" 50)
    run "sudo -n tail -n $n /var/log/nginx/hsb.access.log 2>/dev/null || tail -n $n /var/log/nginx/hsb.access.log"
    ;;
  jobs)
    n=$(lines "${1:-}" 50)
    run "tail -n $n $LOGS/run-jobs.log $LOGS/trend-cron.log $LOGS/backup.log 2>/dev/null"
    ;;
  status)
    run "sudo -n -u hsb bash -lc 'pm2 list' 2>/dev/null || su - hsb -c 'pm2 list'"
    ;;
  *)
    echo "unknown command: $cmd (app, err, follow, grep, nginx, jobs, status)" >&2
    exit 2
    ;;
esac
