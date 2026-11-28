#!/usr/bin/env bash
# Measures the resident memory the HSB site adds to the VPS (Requirements 18.7, 18.15).
# Sum of RSS of: the `hsb-web` PM2 app (process and children) + the `postgres` backend processes
# that serve database `hsb` (found through pg_stat_activity). Sampled over 15 minutes.
#
# Usage: measure-rss.sh [OUTPUT_FILE]       (default: ./rss-measurement-<timestamp>.txt)
# Run as user hsb, with the nvm Node/PM2 on PATH, while the load of ops/runbooks/memory-measurement.md runs.
# Settings (process environment): PM2_APP (default hsb-web), DB_NAME (default hsb),
#   MEASURE_PG_ARGS (default "-h 127.0.0.1 -U hsb", password from ~/.pgpass),
#   DURATION_SECONDS (default 900), SAMPLE_SECONDS (default 10), PM2_BIN (default pm2).
# Notes: RSS counts shared pages in each process, so Postgres backends that share `shared_buffers`
# overstate the total. The figure is an upper bound. The postmaster and background workers are shared
# with the other project and are not counted. No secrets are read or printed.
set -euo pipefail

PM2_APP="${PM2_APP:-hsb-web}"
DB_NAME="${DB_NAME:-hsb}"
PG_ARGS="${MEASURE_PG_ARGS:--h 127.0.0.1 -U hsb}"
DURATION_SECONDS="${DURATION_SECONDS:-900}"
SAMPLE_SECONDS="${SAMPLE_SECONDS:-10}"
PM2_BIN="${PM2_BIN:-pm2}"
OUT="${1:-./rss-measurement-$(date -u +%Y%m%dT%H%M%SZ).txt}"

for tool in "$PM2_BIN" ps awk psql; do
  command -v "$tool" >/dev/null 2>&1 || { echo "measure-rss: tool not found: $tool" >&2; exit 2; }
done
[[ "$DURATION_SECONDS" =~ ^[0-9]+$ && "$SAMPLE_SECONDS" =~ ^[1-9][0-9]*$ ]] || { echo "measure-rss: bad duration or interval" >&2; exit 2; }

# RSS (KiB) of PID and all its descendants.
tree_rss_kib() {
  ps -eo pid=,ppid=,rss= | awk -v root="$1" '
    { ppid[$1] = $2; rss[$1] = $3 }
    END {
      total = 0
      for (p in rss) {
        q = p
        while (q != "" && q != 0) {
          if (q == root) { total += rss[p]; break }
          q = ppid[q]
        }
      }
      print total
    }'
}

pids_rss_kib() {
  [[ $# -eq 0 ]] && { echo 0; return; }
  ps -o rss= -p "$(IFS=,; echo "$*")" 2>/dev/null | awk '{ s += $1 } END { print s + 0 }'
}

app_pid() {
  "$PM2_BIN" pid "$PM2_APP" 2>/dev/null | head -n 1 | tr -d '[:space:]'
}

pg_warned=0
samples=0
sum_total=0
peak_total=0
peak_app=0
peak_pg=0
end=$(( $(date +%s) + DURATION_SECONDS ))

{
  echo "# RSS measurement $(date -u +%Y-%m-%dT%H:%M:%SZ)  app=$PM2_APP db=$DB_NAME duration=${DURATION_SECONDS}s interval=${SAMPLE_SECONDS}s"
  echo "# time, app_mb, postgres_mb, total_mb"
} >"$OUT"

while (( $(date +%s) < end )); do
  pid="$(app_pid)"
  if [[ -z "$pid" || "$pid" == "0" ]]; then
    echo "measure-rss: PM2 app $PM2_APP has no running process" >&2
    exit 1
  fi
  app_kib="$(tree_rss_kib "$pid")"

  pg_kib=0
  # shellcheck disable=SC2086
  if pg_pids="$(psql -X -At $PG_ARGS -d "$DB_NAME" -c "select pid from pg_stat_activity where datname = '$DB_NAME' and pid <> pg_backend_pid()" 2>/dev/null)"; then
    # shellcheck disable=SC2086
    pg_kib="$(pids_rss_kib $pg_pids)"
  elif (( pg_warned == 0 )); then
    echo "measure-rss: warning: cannot query pg_stat_activity, Postgres share is NOT included (check ~/.pgpass and MEASURE_PG_ARGS)" | tee -a "$OUT" >&2
    pg_warned=1
  fi

  total_kib=$(( app_kib + pg_kib ))
  samples=$(( samples + 1 ))
  sum_total=$(( sum_total + total_kib ))
  (( total_kib > peak_total )) && peak_total=$total_kib
  (( app_kib > peak_app )) && peak_app=$app_kib
  (( pg_kib > peak_pg )) && peak_pg=$pg_kib
  printf '%s, %d, %d, %d\n' "$(date -u +%H:%M:%S)" $(( app_kib / 1024 )) $(( pg_kib / 1024 )) $(( total_kib / 1024 )) >>"$OUT"
  sleep "$SAMPLE_SECONDS"
done

if (( samples == 0 )); then
  echo "measure-rss: no samples taken" >&2
  exit 1
fi

avg_mb=$(( sum_total / samples / 1024 ))
peak_mb=$(( peak_total / 1024 ))
verdict="within"
(( peak_total / 1024 > 921 )) && verdict="OVER"   # 0.9 GB = 921.6 MB

{
  echo "# samples=$samples average_total_mb=$avg_mb peak_total_mb=$peak_mb peak_app_mb=$(( peak_app / 1024 )) peak_postgres_mb=$(( peak_pg / 1024 ))"
  echo "# budget 0.9 GB (about 921 MB): peak is $verdict the budget"
} | tee -a "$OUT"
echo "measure-rss: wrote $OUT"
free -m
