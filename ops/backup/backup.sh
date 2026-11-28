#!/usr/bin/env bash
# Nightly backup of the `hsb` database and the media directory (Requirement 16).
#
# Cron (02:00, user hsb):  0 2 * * * /opt/hsb/shared/bin/backup.sh >>/opt/hsb/shared/logs/backup.log 2>&1
# Usage: backup.sh [ENV_FILE]   (default /opt/hsb/shared/.env)
#
# Steps: pg_dump -Fc -> media archive (incremental, full on Sundays) -> age encryption ->
# upload with BACKUP_UPLOAD_CMD -> delete local files -> optional BACKUP_PRUNE_CMD.
# Every step is tried once and retried 3 times, 5 minutes apart. On final failure alert.sh is called
# and nothing at the destination is touched (earlier backups stay as they are).
#
# Settings (process environment wins over the env file; the env file is read, never sourced):
#   MEDIA_DIR            required, media directory
#   AGE_RECIPIENT        required, age public key (OI-4: unset until the owner decides)
#   BACKUP_UPLOAD_CMD    required. The encrypted file path is appended as the LAST argument and the
#                        command is run with eval. Use a command that accepts the file last, for example
#                        `cp -t /some/dir` (tests) or a small wrapper script around rclone, scp or
#                        gh release upload. (OI-4: unset until the owner decides)
#   BACKUP_PRUNE_CMD     optional, run after every upload succeeded. Leave empty when the VPS holds
#                        write-only credentials (Requirement 16.12) and run prune-backups.sh elsewhere
#   BACKUP_DB_NAME       optional, default hsb
#   BACKUP_PG_ARGS       optional, default "-h 127.0.0.1 -U hsb". The password comes from ~hsb/.pgpass (0600)
# Process-only overrides: BACKUP_TMP_DIR (default /opt/hsb/shared/backups-tmp), MARKER_FILE
# (default /opt/hsb/shared/.last-media-backup), RETRY_DELAY_SECONDS (default 300),
# ALERT_SCRIPT (default alert.sh next to this script), BACKUP_DATE (YYYYMMDD, for tests).
#
# Exit codes: 0 ok, 2 env file problem, 3 not configured (OI-4), 1 a step failed after all retries.
set -euo pipefail

ENV_FILE="${1:-/opt/hsb/shared/.env}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ALERT_SCRIPT="${ALERT_SCRIPT:-$SCRIPT_DIR/alert.sh}"
BACKUP_TMP_DIR="${BACKUP_TMP_DIR:-/opt/hsb/shared/backups-tmp}"
MARKER_FILE="${MARKER_FILE:-/opt/hsb/shared/.last-media-backup}"
RETRY_DELAY_SECONDS="${RETRY_DELAY_SECONDS:-300}"
MAX_RETRIES=3

log() { printf '%s backup: %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }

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

notify() {
  "$ALERT_SCRIPT" "$1" "$2" || log "alert could not be sent (see alert.sh output and alerts.log)"
}

if [[ ! -r "$ENV_FILE" ]]; then
  log "env file not readable: $ENV_FILE" >&2
  exit 2
fi

MEDIA_DIR="$(env_get MEDIA_DIR)"
AGE_RECIPIENT="$(env_get AGE_RECIPIENT)"
BACKUP_UPLOAD_CMD="$(env_get BACKUP_UPLOAD_CMD)"
BACKUP_PRUNE_CMD="$(env_get BACKUP_PRUNE_CMD)"
DB_NAME="$(env_get BACKUP_DB_NAME)"
[[ -z "$DB_NAME" ]] && DB_NAME="hsb"
PG_ARGS="$(env_get BACKUP_PG_ARGS)"
[[ -z "$PG_ARGS" ]] && PG_ARGS="-h 127.0.0.1 -U hsb"

missing=()
[[ -z "$BACKUP_UPLOAD_CMD" ]] && missing+=(BACKUP_UPLOAD_CMD)
[[ -z "$AGE_RECIPIENT" ]] && missing+=(AGE_RECIPIENT)
[[ -z "$MEDIA_DIR" ]] && missing+=(MEDIA_DIR)
if [[ ${#missing[@]} -gt 0 ]]; then
  msg="Backup NOT run. Not configured: ${missing[*]}. The backup destination is postponed (OI-4); set these in $ENV_FILE."
  log "$msg" >&2
  notify "Backup not configured" "$msg"
  exit 3
fi
if [[ ! -d "$MEDIA_DIR" ]]; then
  log "MEDIA_DIR is not a directory" >&2
  exit 2
fi
for tool in pg_dump age tar find; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    msg="Backup NOT run. Required tool not found in PATH: $tool"
    log "$msg" >&2
    notify "Backup tool missing" "$msg"
    exit 3
  fi
done

umask 077
mkdir -p "$BACKUP_TMP_DIR"

# One run at a time.
if command -v flock >/dev/null 2>&1; then
  exec 9>"$BACKUP_TMP_DIR/.backup.lock"
  if ! flock -n 9; then
    log "another backup is running, exiting" >&2
    exit 1
  fi
fi

DATE="${BACKUP_DATE:-$(date +%Y%m%d)}"
DOW="$(date +%u)" # 7 = Sunday
FAILED_STEP=""

# retry NAME CMD [ARGS...]: run once, then up to 3 retries, MAX_RETRIES x RETRY_DELAY_SECONDS apart.
retry() {
  local name="$1"
  shift
  local attempt=0
  while true; do
    if "$@"; then
      return 0
    fi
    if (( attempt >= MAX_RETRIES )); then
      log "step '$name' failed after $((attempt + 1)) attempts" >&2
      FAILED_STEP="$name"
      return 1
    fi
    attempt=$((attempt + 1))
    log "step '$name' failed, retry $attempt of $MAX_RETRIES in ${RETRY_DELAY_SECONDS}s" >&2
    sleep "$RETRY_DELAY_SECONDS"
  done
}

do_dump() {
  local out="$1"
  rm -f -- "$out"
  # shellcheck disable=SC2086
  if pg_dump -Fc $PG_ARGS -f "$out" "$DB_NAME"; then
    [[ -s "$out" ]]
  else
    rm -f -- "$out"
    return 1
  fi
}

do_encrypt() {
  local in="$1"
  rm -f -- "$in.age"
  if age -r "$AGE_RECIPIENT" -o "$in.age" "$in"; then
    [[ -s "$in.age" ]]
  else
    rm -f -- "$in.age"
    return 1
  fi
}

do_upload() {
  local file="$1"
  # BACKUP_UPLOAD_CMD gets the encrypted file path as its last argument.
  eval "$BACKUP_UPLOAD_CMD"' "$file"'
}

# Stale encrypted leftovers from a failed night are removed after 3 days; the pre-deploy dumps
# written by deploy.sh are removed after 7 days (design, Release section).
find "$BACKUP_TMP_DIR" -maxdepth 1 -type f -name '*.age' -mtime +3 -delete 2>/dev/null || true
find "$BACKUP_TMP_DIR" -maxdepth 1 -type f -name 'pre-*.dump' -mtime +7 -delete 2>/dev/null || true

# Marker for the next incremental run, taken BEFORE archiving so files written meanwhile are
# included next time.
NEW_MARKER="$BACKUP_TMP_DIR/.media-marker-new"
: >"$NEW_MARKER"

DB_FILE="$BACKUP_TMP_DIR/db-$DATE.dump"
FILES=("$DB_FILE")
MEDIA_FILE=""

log "dumping database"
if ! retry dump do_dump "$DB_FILE"; then
  notify "Backup failed" "Step failed after 3 retries: $FAILED_STEP. Earlier backups are untouched."
  exit 1
fi

# Media archive. Filenames are content hashes and never change, so an incremental archive
# of files newer than the marker is enough between full archives.
make_media_archive() {
  local out="$1" mode="$2" list
  list="$(mktemp "$BACKUP_TMP_DIR/media-list.XXXXXX")"
  if [[ "$mode" == "full" ]]; then
    (cd "$MEDIA_DIR" && find . -type f -print0) >"$list"
  else
    (cd "$MEDIA_DIR" && find . -type f -newer "$MARKER_FILE" -print0) >"$list"
  fi
  if [[ ! -s "$list" ]]; then
    rm -f -- "$list"
    log "no new media files, no media archive today"
    return 0
  fi
  rm -f -- "$out"
  if tar -C "$MEDIA_DIR" --null -T "$list" -czf "$out"; then
    rm -f -- "$list"
    return 0
  fi
  rm -f -- "$list" "$out"
  return 1
}

if [[ "$DOW" == "7" || ! -f "$MARKER_FILE" ]]; then
  MEDIA_FILE="$BACKUP_TMP_DIR/media-full-$DATE.tar.gz"
  mode=full
else
  MEDIA_FILE="$BACKUP_TMP_DIR/media-$DATE.tar.gz"
  mode=incremental
fi
log "archiving media ($mode)"
if ! retry media make_media_archive "$MEDIA_FILE" "$mode"; then
  notify "Backup failed" "Step failed after 3 retries: $FAILED_STEP. Earlier backups are untouched."
  exit 1
fi
[[ -s "$MEDIA_FILE" ]] && FILES+=("$MEDIA_FILE")

# Encrypt, then remove the plaintext as soon as its encrypted copy exists.
ENCRYPTED=()
for f in "${FILES[@]}"; do
  log "encrypting $(basename "$f")"
  if ! retry encrypt do_encrypt "$f"; then
    notify "Backup failed" "Step failed after 3 retries: $FAILED_STEP. Earlier backups are untouched."
    rm -f -- "${FILES[@]}"
    exit 1
  fi
  rm -f -- "$f"
  ENCRYPTED+=("$f.age")
done

# Upload each encrypted file, then delete it locally right away (well inside the 5-minute limit).
for f in "${ENCRYPTED[@]}"; do
  log "uploading $(basename "$f")"
  if ! retry upload do_upload "$f"; then
    notify "Backup failed" "Step failed after 3 retries: $FAILED_STEP ($(basename "$f")). Earlier backups are untouched. Encrypted file kept in $BACKUP_TMP_DIR."
    exit 1
  fi
  rm -f -- "$f"
done

# Everything uploaded: advance the media marker.
mv -f -- "$NEW_MARKER" "$MARKER_FILE"

if [[ -n "$BACKUP_PRUNE_CMD" ]]; then
  log "running BACKUP_PRUNE_CMD"
  if ! eval "$BACKUP_PRUNE_CMD"; then
    log "BACKUP_PRUNE_CMD failed (backup itself succeeded)" >&2
    notify "Backup prune failed" "The backup of $DATE uploaded, but BACKUP_PRUNE_CMD failed. Old backups were not pruned."
  fi
else
  log "BACKUP_PRUNE_CMD not set, pruning is done by prune-backups.sh from the publisher's machine"
fi

log "done"
