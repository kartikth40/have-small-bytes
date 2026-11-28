#!/usr/bin/env bash
# One-command restore from the GitHub Releases backups (OI-4). Runs on the VPS; nothing is needed
# on any other machine.
#
#   restore.sh list                      show the backup dates available
#   restore.sh restore [YYYYMMDD|latest] replace the LIVE database and add the media files of that
#                                        backup (asks you to type RESTORE; --yes skips the prompt)
#   restore.sh check [YYYYMMDD|latest]   test restore into a scratch database and scratch folder,
#                                        compare row and file counts, live site untouched (run as root)
#
# Run `list` and `restore` as hsb:   sudo -iu hsb /opt/hsb/shared/bin/restore.sh restore latest
# Run `check` as root:               sudo /opt/hsb/shared/bin/restore.sh check latest
#
# Restore does, in order: download -> decrypt with BACKUP_AGE_KEY_FILE -> safety dump of the current
# database to backups-tmp/pre-restore-<time>.dump -> pg_restore --clean -> unpack media into
# MEDIA_DIR (adds missing files, never deletes) -> clear the page cache -> pm2 reload hsb-web ->
# health check. Decrypted files are deleted at the end.
#
# Settings (process environment wins over ENV_FILE, default /opt/hsb/shared/.env, read without sourcing):
#   MEDIA_DIR            required
#   BACKUP_AGE_KEY_FILE  optional, default /opt/hsb/shared/backup.key (age private key, mode 600)
#   BACKUP_DB_NAME       optional, default hsb
#   BACKUP_PG_ARGS       optional, default "-h 127.0.0.1 -U hsb" (password from ~hsb/.pgpass)
set -euo pipefail
set +x

ENV_FILE="${ENV_FILE:-/opt/hsb/shared/.env}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GH="$SCRIPT_DIR/github-release.sh"
ROOT="${HSB_ROOT:-/opt/hsb}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3001/api/health}"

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

die() { echo "restore: $*" >&2; exit 2; }
log() { printf 'restore: %s\n' "$*"; }

[[ -r "$ENV_FILE" ]] || die "env file not readable: $ENV_FILE"
MEDIA_DIR="$(env_get MEDIA_DIR)"
KEY_FILE="$(env_get BACKUP_AGE_KEY_FILE)"; [[ -z "$KEY_FILE" ]] && KEY_FILE="/opt/hsb/shared/backup.key"
DB_NAME="$(env_get BACKUP_DB_NAME)"; [[ -z "$DB_NAME" ]] && DB_NAME="hsb"
PG_ARGS="$(env_get BACKUP_PG_ARGS)"; [[ -z "$PG_ARGS" ]] && PG_ARGS="-h 127.0.0.1 -U hsb"

ACTION="${1:-}"
WANT="${2:-latest}"
YES=0
for a in "$@"; do [[ "$a" == "--yes" ]] && YES=1; done
[[ "$WANT" == "--yes" ]] && WANT="latest"

mapfile -t ASSETS < <(ENV_FILE="$ENV_FILE" "$GH" list | tr -d '\r' | sed '/^$/d')

db_dates() {
  printf '%s\n' "${ASSETS[@]}" | sed -nE 's/^db-([0-9]{8})\.dump\.age$/\1/p' | sort -u
}

if [[ "$ACTION" == "list" ]]; then
  if [[ ${#ASSETS[@]} -eq 0 ]]; then echo "No backups found."; exit 0; fi
  echo "Backup dates (newest last):"
  db_dates | sed 's/^/  /'
  exit 0
fi

[[ "$ACTION" == "restore" || "$ACTION" == "check" ]] || {
  echo "usage: restore.sh list | restore [YYYYMMDD|latest] [--yes] | check [YYYYMMDD|latest]" >&2
  exit 2
}
[[ -n "$MEDIA_DIR" && -d "$MEDIA_DIR" ]] || die "MEDIA_DIR is missing or not a directory"
[[ -r "$KEY_FILE" ]] || die "age key not readable: $KEY_FILE (paste it back from your password manager after a server loss)"
for tool in age pg_restore pg_dump tar; do command -v "$tool" >/dev/null 2>&1 || die "tool not found: $tool"; done

mapfile -t DATES < <(db_dates)
[[ ${#DATES[@]} -gt 0 ]] || die "no database backups found in the release"
if [[ "$WANT" == "latest" ]]; then
  DATE="${DATES[${#DATES[@]}-1]}"
else
  [[ "$WANT" =~ ^[0-9]{8}$ ]] || die "date must be YYYYMMDD or latest"
  printf '%s\n' "${DATES[@]}" | grep -qx "$WANT" || die "no database backup for $WANT (run: restore.sh list)"
  DATE="$WANT"
fi

# Media for DATE: the newest full archive on or before DATE, plus later incrementals up to DATE.
FULL_DATE="$(printf '%s\n' "${ASSETS[@]}" | sed -nE 's/^media-full-([0-9]{8})\.tar\.gz\.age$/\1/p' | sort -u | awk -v d="$DATE" '$1 <= d' | tail -n 1)"
MEDIA_ASSETS=()
if [[ -n "$FULL_DATE" ]]; then
  MEDIA_ASSETS+=("media-full-$FULL_DATE.tar.gz.age")
  while IFS= read -r d; do
    MEDIA_ASSETS+=("media-$d.tar.gz.age")
  done < <(printf '%s\n' "${ASSETS[@]}" | sed -nE 's/^media-([0-9]{8})\.tar\.gz\.age$/\1/p' | sort -u | awk -v f="$FULL_DATE" -v d="$DATE" '$1 > f && $1 <= d')
fi

umask 077
WORK="$(mktemp -d "${TMPDIR:-/tmp}/hsb-restore.XXXXXX")"
trap 'rm -rf -- "$WORK"' EXIT

log "downloading db-$DATE.dump.age and ${#MEDIA_ASSETS[@]} media archive(s)"
ENV_FILE="$ENV_FILE" "$GH" download "db-$DATE.dump.age" "$WORK"
for m in "${MEDIA_ASSETS[@]}"; do ENV_FILE="$ENV_FILE" "$GH" download "$m" "$WORK"; done

if [[ "$ACTION" == "check" ]]; then
  [[ "$(id -u)" -eq 0 ]] || die "run check as root (it creates a scratch database as postgres)"
  args=("$WORK/db-$DATE.dump.age")
  for m in "${MEDIA_ASSETS[@]}"; do args+=("$WORK/$m"); done
  if [[ ${#MEDIA_ASSETS[@]} -eq 0 ]]; then
    # No media backed up yet: hand the drill an empty, encrypted archive.
    tar -czf "$WORK/empty.tar.gz" -T /dev/null
    age -r "$(age-keygen -y "$KEY_FILE")" -o "$WORK/empty.tar.gz.age" "$WORK/empty.tar.gz"
    args+=("$WORK/empty.tar.gz.age")
  fi
  # Files written since the backup are expected; allow some drift on a live site.
  ENV_FILE="$ENV_FILE" PGPASSFILE="${PGPASSFILE:-/home/hsb/.pgpass}" AGE_IDENTITY_FILE="$KEY_FILE" \
    DRILL_ROW_TOLERANCE="${DRILL_ROW_TOLERANCE:-50}" DRILL_FILE_TOLERANCE="${DRILL_FILE_TOLERANCE:-20}" \
    bash "$SCRIPT_DIR/restore-drill.sh" "${args[@]}"
  exit $?
fi

# ---- restore (live)
if (( ! YES )); then
  echo
  echo "This REPLACES the live database '$DB_NAME' with the backup of $DATE."
  echo "Everything written after that backup (posts, comments, readers) is lost."
  echo "A safety dump of the current database is taken first."
  read -r -p "Type RESTORE to continue: " answer
  [[ "$answer" == "RESTORE" ]] || { echo "Cancelled."; exit 1; }
fi

mkdir -p "$ROOT/shared/backups-tmp"
SAFETY="$ROOT/shared/backups-tmp/pre-restore-$(date +%Y%m%d-%H%M%S).dump"
log "safety dump of the current database -> $SAFETY"
# shellcheck disable=SC2086
pg_dump -Fc $PG_ARGS -f "$SAFETY" "$DB_NAME"

log "decrypting and restoring the database"
age -d -i "$KEY_FILE" -o "$WORK/db.dump" "$WORK/db-$DATE.dump.age"
# The hsb role has statement_timeout 15s; a restore may need longer.
# shellcheck disable=SC2086
PGOPTIONS='-c statement_timeout=0' pg_restore --clean --if-exists --no-owner --no-privileges $PG_ARGS -d "$DB_NAME" "$WORK/db.dump"
rm -f -- "$WORK/db.dump"

for m in "${MEDIA_ASSETS[@]}"; do
  log "restoring media from $m"
  age -d -i "$KEY_FILE" -o "$WORK/media.tar.gz" "$WORK/$m"
  tar -xzf "$WORK/media.tar.gz" -C "$MEDIA_DIR"
  rm -f -- "$WORK/media.tar.gz"
done

# Cached pages and data would still show the old content until they expire.
rm -rf -- "$ROOT/current/.next/cache" 2>/dev/null || true

export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [[ -s "$NVM_DIR/nvm.sh" ]]; then set +u; . "$NVM_DIR/nvm.sh" >/dev/null 2>&1 || true; set -u; fi
if command -v pm2 >/dev/null 2>&1 && pm2 describe hsb-web >/dev/null 2>&1; then
  log "reloading hsb-web"
  pm2 reload hsb-web --update-env >/dev/null
  for i in $(seq 1 15); do
    if curl -fsS -o /dev/null --max-time 3 "$HEALTH_URL"; then log "health check passed"; break; fi
    [[ "$i" -eq 15 ]] && log "WARNING: health check did not pass; check: pm2 logs hsb-web"
    sleep 2
  done
else
  log "pm2 app hsb-web not found; start it with pm2 to serve the restored data"
fi

log "done. Restored backup $DATE. Safety dump kept at $SAFETY (removed after 7 days)."
