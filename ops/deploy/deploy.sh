#!/usr/bin/env bash
# Deploy an unpacked Release (design section 10, Requirement 15.6 to 15.10). Runs on the VPS as `hsb`,
# normally from deploy-gate.sh, as /opt/hsb/releases/<timestamp>/ops/deploy/deploy.sh <timestamp>.
#
# Steps, stopping at the first failure:
#   b  link shared/.env into the Release
#   c  pg_dump -Fc to shared/backups-tmp/pre-<timestamp>.dump
#   d  node node_modules/payload/bin.js migrate --use-swc (full environment loaded)
#   e  atomic swap of the `current` symlink
#   f  pm2 reload hsb-web --update-env (first deploy: pm2 start from the Release's ecosystem file)
#   g  health poll every 2 s, up to 15 attempts
# A failure in b, c or d leaves `current` unchanged. A failed health check relinks `current` to the
# previous Release, reloads PM2 and re-checks. With no previous Release it reports
# "no rollback target". After success, only the 2 newest Releases remain (never `current`'s target;
# `shared/` is never touched).
#
# Test overrides: HSB_ROOT (default /opt/hsb), HEALTH_URL, HEALTH_ATTEMPTS, HEALTH_INTERVAL.
# The env file is read by with-pg-env.cjs and load-env.cjs only. Nothing here prints its contents.
set -euo pipefail
set +x

# CI reaches this through a non-interactive SSH forced command, which does not load ~/.bashrc, so
# hsb's nvm Node and PM2 are not on PATH (and /usr/bin/node is the other project's system Node).
# Load nvm explicitly so `node` and `pm2` are hsb's own.
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [ -s "$NVM_DIR/nvm.sh" ]; then
  set +u
  # shellcheck disable=SC1091
  . "$NVM_DIR/nvm.sh" >/dev/null 2>&1 || true
  set -u
fi
case "$(command -v node || true)" in
  "$NVM_DIR"/*) ;;
  *) echo "ERROR: node is not hsb's nvm Node ($(command -v node || echo none)). See ops/runbooks/node-on-vps.md." >&2; exit 1 ;;
esac
command -v pm2 >/dev/null 2>&1 || { echo "ERROR: pm2 not found for hsb (npm install -g pm2 under nvm)." >&2; exit 1; }

TS="${1:-}"
if ! [[ "$TS" =~ ^[0-9]{8}-[0-9]{6}$ ]]; then
  echo "ERROR: usage: deploy.sh <timestamp YYYYMMDD-HHMMSS>" >&2
  exit 2
fi

ROOT="${HSB_ROOT:-/opt/hsb}"
RELEASES="$ROOT/releases"
SHARED="$ROOT/shared"
CURRENT="$ROOT/current"
RELEASE="$RELEASES/$TS"
ENV_FILE="$SHARED/.env"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3001/api/health}"
HEALTH_ATTEMPTS="${HEALTH_ATTEMPTS:-15}"
HEALTH_INTERVAL="${HEALTH_INTERVAL:-2}"
KEEP=2 # current + one rollback target; each Release is about 0.9 GB on disk

log() { printf '[deploy %s] %s\n' "$TS" "$*"; }

# Remove only this Release's directory, and only when it is inside $RELEASES and not `current`.
discard_release() {
  local target
  target="$(readlink -f "$CURRENT" 2>/dev/null || true)"
  if [ -d "$RELEASE" ] && [ "$(readlink -f "$RELEASE")" != "$target" ]; then
    rm -rf "${RELEASES:?}/${TS:?}"
  fi
}

fail_before_swap() {
  log "FAILED: $1. current is unchanged."
  rm -f "$SHARED/backups-tmp/pre-$TS.dump.partial" 2>/dev/null || true
  discard_release
  exit 1
}

health_check() {
  local i
  for ((i = 1; i <= HEALTH_ATTEMPTS; i++)); do
    if curl -fsS -o /dev/null --max-time 3 "$HEALTH_URL" >/dev/null 2>&1; then
      log "health check passed (attempt $i)"
      return 0
    fi
    [ "$i" -lt "$HEALTH_ATTEMPTS" ] && sleep "$HEALTH_INTERVAL"
  done
  log "health check failed after $HEALTH_ATTEMPTS attempts"
  return 1
}

reload_app() {
  if pm2 describe hsb-web >/dev/null 2>&1; then
    pm2 reload hsb-web --update-env >/dev/null
  else
    pm2 start "$CURRENT/ops/pm2/ecosystem.config.cjs" >/dev/null
    pm2 save >/dev/null || true
  fi
}

swap_current() { # $1 = target directory
  ln -sfn "$1" "$ROOT/current.new"
  mv -T "$ROOT/current.new" "$CURRENT"
}

[ -d "$RELEASE" ] || { log "FAILED: $RELEASE does not exist."; exit 1; }
# nginx (www-data) serves $RELEASE/.next/static directly, so the Release root must be traversable.
chmod 755 "$RELEASE"
chmod -R a+rX "$RELEASE/.next/static" "$RELEASE/public" 2>/dev/null || true
[ -f "$RELEASE/node_modules/payload/bin.js" ] || fail_before_swap "Release has no node_modules/payload"

# Remember the previous Release before anything changes.
PREVIOUS=""
if [ -L "$CURRENT" ]; then
  PREVIOUS="$(readlink -f "$CURRENT" 2>/dev/null || true)"
  [ -d "$PREVIOUS" ] || PREVIOUS=""
  [ "$PREVIOUS" = "$(readlink -f "$RELEASE")" ] && PREVIOUS=""
fi

# (b) link the shared environment file
[ -f "$ENV_FILE" ] || fail_before_swap "$ENV_FILE is missing"
ln -sfn "$ENV_FILE" "$RELEASE/.env" || fail_before_swap "cannot link .env"
log "(b) .env linked"

# (c) database dump
mkdir -p "$SHARED/backups-tmp"
export HSB_ENV_FILE="$ENV_FILE"
DUMP="$SHARED/backups-tmp/pre-$TS.dump"
if ! node "$RELEASE/ops/deploy/with-pg-env.cjs" pg_dump -Fc -f "$DUMP.partial"; then
  rm -f "$DUMP.partial"
  fail_before_swap "pg_dump failed"
fi
mv "$DUMP.partial" "$DUMP"
log "(c) pg_dump written to backups-tmp/pre-$TS.dump"

# (d) migrations, run from the Release with the full environment loaded
if ! (cd "$RELEASE" && NODE_ENV=production node -r ./ops/pm2/load-env.cjs node_modules/payload/bin.js migrate --use-swc); then
  fail_before_swap "payload migrate failed"
fi
log "(d) migrations applied"

# (e) atomic swap
swap_current "$RELEASE"
log "(e) current -> $TS"

# (f) reload and (g) health
rollback() {
  if [ -z "$PREVIOUS" ]; then
    log "no rollback target. The new Release stays active but is unhealthy."
    return 1
  fi
  log "rolling back to $(basename "$PREVIOUS")"
  swap_current "$PREVIOUS"
  reload_app || true
  if health_check; then
    log "rollback succeeded. Deployment FAILED."
  else
    log "rollback health check also failed. Investigate now."
  fi
  discard_release
  return 1
}

if ! reload_app; then
  log "pm2 reload failed"
  rollback || true
  exit 1
fi
log "(f) pm2 reloaded"

if ! health_check; then
  rollback || true
  exit 1
fi

# Prune: keep the KEEP newest Releases, never current's target.
ACTIVE="$(readlink -f "$CURRENT")"
COUNT=0
while IFS= read -r name; do
  COUNT=$((COUNT + 1))
  [ "$COUNT" -le "$KEEP" ] && continue
  dir="$RELEASES/$name"
  [ "$(readlink -f "$dir")" = "$ACTIVE" ] && continue
  rm -rf "${RELEASES:?}/${name:?}"
  log "pruned $name"
done < <(ls -1 "$RELEASES" | grep -E '^[0-9]{8}-[0-9]{6}$' | sort -r)

# Install this Release's cron and backup scripts (cron calls them from shared/bin). The deploy gate
# is not replaced here: it is installed once by the owner.
mkdir -p "$SHARED/bin"
for f in "$RELEASE"/ops/cron/*.sh "$RELEASE"/ops/backup/*.sh; do
  if [ -f "$f" ]; then install -m 755 "$f" "$SHARED/bin/$(basename "$f")"; fi
done
log "scripts installed in shared/bin"

log "deployment succeeded"
