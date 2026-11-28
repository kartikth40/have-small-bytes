#!/usr/bin/env bash
# Prunes old backups at the destination. Run from the PUBLISHER'S machine, which holds the
# retention credentials (the VPS holds write-only credentials, Requirements 16.5, 16.6, 16.12).
#
# Usage: prune-backups.sh [--apply] [CONFIG_FILE]
#   Without --apply it only prints what it would delete (dry run).
#   CONFIG_FILE (optional, read without sourcing) may define the two variables below.
#
# Settings (process environment wins over CONFIG_FILE):
#   BACKUP_LIST_CMD     required. Prints the file names at the destination, one per line
#   BACKUP_DELETE_CMD   required with --apply. Deletes one file; the file NAME is appended as the last argument
#   PRUNE_NOW_YYYYMMDD  optional, overrides today's date (tests)
#
# Rules:
#   Database dumps `db-YYYYMMDD*`: keep the 7 newest days, the 4 newest Sundays, the 6 newest
#   first-of-month days, and always the newest. A kept day keeps all its files.
#   Nothing is deleted when the newest dump is more than 2 days old (the latest upload may have failed).
#   Media `media-YYYYMMDD*` and `media-full-YYYYMMDD*`: delete only files older than 30 days that
#   are superseded by a newer full archive. The newest full archive is never deleted.
#   Other names are never touched.
set -euo pipefail

APPLY=0
CONFIG_FILE=""
for arg in "$@"; do
  case "$arg" in
    --apply) APPLY=1 ;;
    *) CONFIG_FILE="$arg" ;;
  esac
done

env_get() {
  local name="$1" value
  if [[ -n "${!name:-}" ]]; then
    printf '%s' "${!name}"
    return
  fi
  if [[ -n "$CONFIG_FILE" && -r "$CONFIG_FILE" ]]; then
    value="$(grep -E "^[[:space:]]*(export[[:space:]]+)?${name}=" "$CONFIG_FILE" | tail -n 1 | cut -d= -f2- | tr -d '\r' || true)"
    if [[ "$value" == \"*\" || "$value" == \'*\' ]]; then
      value="${value:1:${#value}-2}"
    fi
    printf '%s' "$value"
  fi
}

LIST_CMD="$(env_get BACKUP_LIST_CMD)"
DELETE_CMD="$(env_get BACKUP_DELETE_CMD)"
if [[ -z "$LIST_CMD" ]]; then
  echo "prune: BACKUP_LIST_CMD is not set. The backup destination is postponed (OI-4); nothing to prune." >&2
  exit 3
fi
if (( APPLY )) && [[ -z "$DELETE_CMD" ]]; then
  echo "prune: BACKUP_DELETE_CMD is not set; cannot --apply." >&2
  exit 3
fi

TODAY="${PRUNE_NOW_YYYYMMDD:-$(date +%Y%m%d)}"
to_date() { printf '%s-%s-%s' "${1:0:4}" "${1:4:2}" "${1:6:2}"; }
day_number() { echo $(( $(date -u -d "$(to_date "$1")" +%s) / 86400 )); }

mapfile -t ALL < <(eval "$LIST_CMD" | tr -d '\r' | sed '/^$/d')

DB_NAMES=()
MEDIA_NAMES=()
for n in "${ALL[@]}"; do
  base="$(basename "$n")"
  if [[ "$base" =~ ^db-([0-9]{8})([.-].*)?$ ]]; then DB_NAMES+=("$n")
  elif [[ "$base" =~ ^media-(full-)?([0-9]{8})([.-].*)?$ ]]; then MEDIA_NAMES+=("$n")
  fi
done

declare -A DEL=()

# ---- database dumps
declare -A DAY_OF=()
DAYS=()
for n in "${DB_NAMES[@]}"; do
  base="$(basename "$n")"
  [[ "$base" =~ ^db-([0-9]{8}) ]]
  DAY_OF["$n"]="${BASH_REMATCH[1]}"
  DAYS+=("${BASH_REMATCH[1]}")
done
if (( ${#DAYS[@]} > 0 )); then
  mapfile -t DAYS < <(printf '%s\n' "${DAYS[@]}" | sort -ru)
  newest="${DAYS[0]}"
  age_days=$(( $(day_number "$TODAY") - $(day_number "$newest") ))
  if (( age_days > 2 )); then
    echo "prune: newest database backup is $age_days days old ($newest). Not pruning: the latest upload may have failed." >&2
    exit 4
  fi
  declare -A KEEP=()
  KEEP["$newest"]=1
  i=0
  for d in "${DAYS[@]}"; do
    (( i < 7 )) && KEEP["$d"]=1
    i=$((i + 1))
  done
  w=0; m=0
  for d in "${DAYS[@]}"; do
    if (( w < 4 )) && [[ "$(date -u -d "$(to_date "$d")" +%u)" == "7" ]]; then KEEP["$d"]=1; w=$((w + 1)); fi
    if (( m < 6 )) && [[ "${d:6:2}" == "01" ]]; then KEEP["$d"]=1; m=$((m + 1)); fi
  done
  for n in "${DB_NAMES[@]}"; do
    [[ -z "${KEEP[${DAY_OF[$n]}]:-}" ]] && DEL["$n"]=1
  done
fi

# ---- media archives (30 days, only when superseded by a newer full archive)
CUTOFF="$(date -u -d "$(to_date "$TODAY") - 30 days" +%Y%m%d)"
newest_full=""
for n in "${MEDIA_NAMES[@]}"; do
  base="$(basename "$n")"
  if [[ "$base" =~ ^media-full-([0-9]{8}) ]]; then
    [[ "${BASH_REMATCH[1]}" > "$newest_full" ]] && newest_full="${BASH_REMATCH[1]}"
  fi
done
for n in "${MEDIA_NAMES[@]}"; do
  base="$(basename "$n")"
  [[ "$base" =~ ^media-(full-)?([0-9]{8}) ]]
  d="${BASH_REMATCH[2]}"
  if [[ -n "$newest_full" && "$d" < "$CUTOFF" && "$d" < "$newest_full" ]]; then
    DEL["$n"]=1
  fi
done

count=0
for n in "${ALL[@]}"; do
  [[ -z "${DEL[$n]:-}" ]] && continue
  count=$((count + 1))
  if (( APPLY )); then
    echo "prune: deleting $n"
    eval "$DELETE_CMD"' "$n"'
  else
    echo "prune: would delete $n"
  fi
done
echo "prune: $count file(s) $( ((APPLY)) && echo deleted || echo 'would be deleted (dry run, use --apply)')"
