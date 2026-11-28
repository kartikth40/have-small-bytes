#!/usr/bin/env bash
# Backup_Destination adapter for GitHub Releases (OI-4: private repository, one release named by
# BACKUP_GH_RELEASE that holds every encrypted backup file as an asset).
#
# Usage:
#   github-release.sh upload FILE     upload one file (replaces an asset with the same name)
#   github-release.sh list            print asset names, one per line
#   github-release.sh download NAME DIR   download one asset into DIR
#   github-release.sh delete NAME     delete one asset by name
#   github-release.sh prune [--dry-run]   apply the retention rules of prune-backups.sh to the release
#
# Wiring (in /opt/hsb/shared/.env, read without sourcing):
#   BACKUP_UPLOAD_CMD=/opt/hsb/shared/bin/github-release.sh upload
#   BACKUP_PRUNE_CMD=/opt/hsb/shared/bin/github-release.sh prune
#   BACKUP_GH_REPO=<owner>/<private-backups-repo>
#   BACKUP_GH_RELEASE=backups                       (optional, default "backups")
#   BACKUP_GH_TOKEN_FILE=/opt/hsb/shared/.gh-backup-token   (optional, this is the default)
#
# The token file (owner hsb, mode 600) holds one fine-grained personal access token limited to the
# backups repository with "Contents: Read and write". It is passed to gh through the environment of
# this process only and is never printed. Files are already age-encrypted by backup.sh.
#
# Trade-off (recorded in docs/decisions.md): GitHub has no write-only token, so this token can also
# delete assets. Requirement 16.12 (write-only credentials on the VPS) is waived for this destination.
#
# Exit codes: 0 ok, 2 usage or configuration error, 1 gh failed.
set -euo pipefail
set +x

ENV_FILE="${ENV_FILE:-/opt/hsb/shared/.env}"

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

REPO="$(env_get BACKUP_GH_REPO)"
RELEASE="$(env_get BACKUP_GH_RELEASE)"; [[ -z "$RELEASE" ]] && RELEASE="backups"
TOKEN_FILE="$(env_get BACKUP_GH_TOKEN_FILE)"; [[ -z "$TOKEN_FILE" ]] && TOKEN_FILE="/opt/hsb/shared/.gh-backup-token"

[[ -n "$REPO" ]] || { echo "github-release: BACKUP_GH_REPO is not set in $ENV_FILE" >&2; exit 2; }
[[ "$REPO" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || { echo "github-release: BACKUP_GH_REPO must look like owner/repo" >&2; exit 2; }
[[ "$RELEASE" =~ ^[A-Za-z0-9_.-]+$ ]] || { echo "github-release: BACKUP_GH_RELEASE has invalid characters" >&2; exit 2; }
[[ -r "$TOKEN_FILE" ]] || { echo "github-release: token file not readable: $TOKEN_FILE" >&2; exit 2; }
command -v gh >/dev/null 2>&1 || { echo "github-release: gh (GitHub CLI) is not installed" >&2; exit 2; }

GH_TOKEN="$(tr -d '\r\n' <"$TOKEN_FILE")"
[[ -n "$GH_TOKEN" ]] || { echo "github-release: token file is empty" >&2; exit 2; }
export GH_TOKEN
export GH_PROMPT_DISABLED=1 GH_NO_UPDATE_NOTIFIER=1

ensure_release() {
  if ! gh release view "$RELEASE" -R "$REPO" >/dev/null 2>&1; then
    gh release create "$RELEASE" -R "$REPO" --title "Encrypted blog backups" \
      --notes "age-encrypted database dumps and media archives. Managed by ops/backup/github-release.sh." >/dev/null
  fi
}

cmd="${1:-}"
case "$cmd" in
  upload)
    file="${2:-}"
    [[ -n "$file" && -r "$file" ]] || { echo "github-release: upload needs a readable FILE" >&2; exit 2; }
    ensure_release
    gh release upload "$RELEASE" "$file" -R "$REPO" --clobber >/dev/null
    ;;
  list)
    gh release view "$RELEASE" -R "$REPO" --json assets -q '.assets[].name' 2>/dev/null || true
    ;;
  download)
    name="${2:-}"
    dir="${3:-}"
    [[ -n "$name" && "$name" != */* && -n "$dir" && -d "$dir" ]] || { echo "github-release: download needs NAME and an existing DIR" >&2; exit 2; }
    gh release download "$RELEASE" -R "$REPO" -p "$name" -D "$dir" --clobber >/dev/null
    ;;
  delete)
    name="${2:-}"
    [[ -n "$name" && "$name" != */* ]] || { echo "github-release: delete needs an asset NAME" >&2; exit 2; }
    gh release delete-asset "$RELEASE" "$name" -R "$REPO" -y >/dev/null
    ;;
  prune)
    self="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
    apply="--apply"
    [[ "${2:-}" == "--dry-run" ]] && apply=""
    export BACKUP_LIST_CMD="$self list"
    export BACKUP_DELETE_CMD="$self delete"
    exec "$(dirname "$self")/prune-backups.sh" $apply
    ;;
  *)
    echo "usage: github-release.sh upload FILE | list | download NAME DIR | delete NAME | prune [--dry-run]" >&2
    exit 2
    ;;
esac
