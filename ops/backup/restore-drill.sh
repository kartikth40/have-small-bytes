#!/usr/bin/env bash
# Monthly Restore_Drill (Requirement 16.8, 16.9). Run manually by the publisher.
#
# Restores the latest database backup into a scratch database and compares the row count of
# every table with production; restores the media archives into a scratch directory and compares
# the file count with the media directory. Appends one result block to restore-drills.log.
#
# Usage: restore-drill.sh DB_BACKUP.dump.age MEDIA_FULL.tar.gz.age [MEDIA_INCREMENTAL.tar.gz.age ...]
#   The encrypted files are downloaded by the publisher beforehand (read credentials stay off the VPS).
#   Media archives are extracted in the order given: the full archive first, then incrementals oldest to newest.
#
# Settings (process environment wins over ENV_FILE, default /opt/hsb/shared/.env, read without sourcing):
#   AGE_IDENTITY_FILE      required, path to the age private key file (never printed, never stored by this script)
#   MEDIA_DIR              required, production media directory
#   BACKUP_DB_NAME         optional, default hsb
#   BACKUP_PG_ARGS         optional, default "-h 127.0.0.1 -U hsb" (password from ~/.pgpass), used to count production rows
#   DRILL_PG_ADMIN_PREFIX  optional, default "sudo -u postgres": prefix of the commands that create, fill and drop the scratch database
#   DRILL_ROW_TOLERANCE    optional, default 0: rows written to one table since the backup
#   DRILL_FILE_TOLERANCE   optional, default 0: files written since the backup
#   DRILL_LOG              optional, default /opt/hsb/shared/restore-drills.log
# Exit codes: 0 pass, 1 fail (counts differ more than tolerated), 2 usage or config error, 3 not configured (OI-4).
set -euo pipefail

ENV_FILE="${ENV_FILE:-/opt/hsb/shared/.env}"
DRILL_LOG="${DRILL_LOG:-/opt/hsb/shared/restore-drills.log}"

env_get() {
  local name="$1" value
  if [[ -n "${!name:-}" ]]; then
    printf '%s' "${!name}"
    return
  fi
  value="$(grep -E "^[[:space:]]*(export[[:space:]]+)?${name}=" "$ENV_FILE" 2>/dev/null | tail -n 1 | cut -d= -f2- | tr -d '\r' || true)"
  if [[ "$value" == \"*\" || "$value" == \'*\' ]]; then
    value="${value:1:${#value}-2}"
  fi
  printf '%s' "$value"
}

if [[ $# -lt 2 ]]; then
  echo "usage: restore-drill.sh DB_BACKUP.dump.age MEDIA_FULL.tar.gz.age [MEDIA_INCREMENTAL.tar.gz.age ...]" >&2
  exit 2
fi
DB_BACKUP="$1"
shift
MEDIA_BACKUPS=("$@")

IDENTITY="$(env_get AGE_IDENTITY_FILE)"
MEDIA_DIR="$(env_get MEDIA_DIR)"
DB_NAME="$(env_get BACKUP_DB_NAME)"; [[ -z "$DB_NAME" ]] && DB_NAME="hsb"
PG_ARGS="$(env_get BACKUP_PG_ARGS)"; [[ -z "$PG_ARGS" ]] && PG_ARGS="-h 127.0.0.1 -U hsb"
ADMIN="$(env_get DRILL_PG_ADMIN_PREFIX)"; [[ -z "$ADMIN" ]] && ADMIN="sudo -u postgres"
ROW_TOL="$(env_get DRILL_ROW_TOLERANCE)"; [[ -z "$ROW_TOL" ]] && ROW_TOL=0
FILE_TOL="$(env_get DRILL_FILE_TOLERANCE)"; [[ -z "$FILE_TOL" ]] && FILE_TOL=0

if [[ -z "$IDENTITY" ]]; then
  echo "restore-drill: AGE_IDENTITY_FILE is not set. The backup destination and keys are postponed (OI-4); there is nothing to restore yet." >&2
  exit 3
fi
if [[ ! -r "$IDENTITY" ]]; then echo "restore-drill: AGE_IDENTITY_FILE is not readable" >&2; exit 2; fi
if [[ -z "$MEDIA_DIR" || ! -d "$MEDIA_DIR" ]]; then echo "restore-drill: MEDIA_DIR is missing or not a directory" >&2; exit 2; fi
[[ "$ROW_TOL" =~ ^[0-9]+$ && "$FILE_TOL" =~ ^[0-9]+$ ]] || { echo "restore-drill: tolerances must be whole numbers" >&2; exit 2; }
for f in "$DB_BACKUP" "${MEDIA_BACKUPS[@]}"; do
  [[ -r "$f" ]] || { echo "restore-drill: not readable: $f" >&2; exit 2; }
done
for tool in age pg_restore psql tar; do
  command -v "$tool" >/dev/null 2>&1 || { echo "restore-drill: tool not found: $tool" >&2; exit 2; }
done

umask 077
WORK="$(mktemp -d)"
SCRATCH_DB="hsb_drill_$(date +%Y%m%d%H%M%S)"
SCRATCH_MEDIA="$WORK/media"
DB_CREATED=0
mkdir -p "$SCRATCH_MEDIA"

cleanup() {
  if (( DB_CREATED )); then
    # shellcheck disable=SC2086
    $ADMIN dropdb --if-exists "$SCRATCH_DB" >/dev/null 2>&1 || echo "restore-drill: could not drop scratch database $SCRATCH_DB, drop it by hand" >&2
  fi
  rm -rf -- "$WORK"
}
trap cleanup EXIT

count_query="select table_schema || '.' || table_name || '|' || (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text from information_schema.tables where table_type = 'BASE TABLE' and table_schema not in ('pg_catalog', 'information_schema') order by 1"

# --- database
age -d -i "$IDENTITY" -o "$WORK/db.dump" "$DB_BACKUP"
# shellcheck disable=SC2086
$ADMIN createdb "$SCRATCH_DB"
DB_CREATED=1
# shellcheck disable=SC2086
# Fed through stdin: the dump sits in a 0700 directory that the postgres user cannot read.
$ADMIN pg_restore --no-owner --no-privileges -d "$SCRATCH_DB" <"$WORK/db.dump"
rm -f -- "$WORK/db.dump"

# shellcheck disable=SC2086
$ADMIN psql -X -At -d "$SCRATCH_DB" -c "$count_query" >"$WORK/restored.counts"
# shellcheck disable=SC2086
psql -X -At $PG_ARGS -d "$DB_NAME" -c "$count_query" >"$WORK/prod.counts"

# --- media
for m in "${MEDIA_BACKUPS[@]}"; do
  age -d -i "$IDENTITY" -o "$WORK/media.tar.gz" "$m"
  tar -xzf "$WORK/media.tar.gz" -C "$SCRATCH_MEDIA"
  rm -f -- "$WORK/media.tar.gz"
done
restored_files="$(find "$SCRATCH_MEDIA" -type f | wc -l | tr -d ' ')"
prod_files="$(find "$MEDIA_DIR" -type f | wc -l | tr -d ' ')"

# --- compare
result="PASS"
details=""
declare -A RESTORED=()
while IFS='|' read -r table cnt; do RESTORED["$table"]="$cnt"; done <"$WORK/restored.counts"
while IFS='|' read -r table prod; do
  restored="${RESTORED[$table]:-missing}"
  if [[ "$restored" == "missing" ]]; then
    result="FAIL"; details+="  table $table: missing in restore (production $prod)"$'\n'; continue
  fi
  diff=$(( prod - restored )); (( diff < 0 )) && diff=$(( -diff ))
  if (( diff > ROW_TOL )); then
    result="FAIL"; details+="  table $table: production $prod, restored $restored, difference $diff > tolerance $ROW_TOL"$'\n'
  fi
done <"$WORK/prod.counts"

fdiff=$(( prod_files - restored_files )); (( fdiff < 0 )) && fdiff=$(( -fdiff ))
if (( fdiff > FILE_TOL )); then
  result="FAIL"; details+="  media files: production $prod_files, restored $restored_files, difference $fdiff > tolerance $FILE_TOL"$'\n'
fi

mkdir -p "$(dirname "$DRILL_LOG")"
{
  echo "=== restore drill $(date -u +%Y-%m-%dT%H:%M:%SZ): $result ==="
  echo "  database backup: $(basename "$DB_BACKUP")"
  for m in "${MEDIA_BACKUPS[@]}"; do echo "  media backup: $(basename "$m")"; done
  echo "  tables compared: $(wc -l <"$WORK/prod.counts" | tr -d ' ')  media files: production $prod_files, restored $restored_files"
  echo "  tolerance: rows $ROW_TOL per table, files $FILE_TOL"
  [[ -n "$details" ]] && printf '%s' "$details"
  echo
} | tee -a "$DRILL_LOG"

if [[ "$result" != "PASS" ]]; then
  echo "restore-drill: FAILED. Fix the cause and repeat the drill before the next 02:00 backup (Requirement 16.9)." >&2
  exit 1
fi
