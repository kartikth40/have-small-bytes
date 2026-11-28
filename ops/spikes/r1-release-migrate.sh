#!/usr/bin/env bash
# Spike R-1 (design D-8): run `payload migrate` from a packaged Release.
#
# Unpacks the standalone build into a temp directory, installs production
# node_modules there (`npm ci --omit=dev` only; @swc-node/register, needed by
# --use-swc, is a runtime dependency), and runs
# `node node_modules/payload/bin.js migrate --use-swc`.
# The full environment (as shared/.env on the VPS) must be exported by the owner;
# the script does not read or copy .env.local.
# Prerequisites: package.json has "type": "module" and pins @swc-node/register in dependencies;
# package-lock.json is in sync; network access for npm.
#
# Usage (from the repository root, after `npm run build`):
#   DATABASE_URI=<throwaway database URI> bash ops/spikes/r1-release-migrate.sh
#
# DATABASE_URI is read from the environment and is never printed.
# Set KEEP_TMP=1 to keep the temp directory after the run (default: removed).
set -euo pipefail

# Git Bash on Windows rewrites env values that look like POSIX paths
# (for example MEDIA_BASE_URL=/media). Disable that. Harmless on Linux.
export MSYS_NO_PATHCONV=1
export MSYS2_ENV_CONV_EXCL='*'

if [ -z "${DATABASE_URI:-}" ]; then
  echo "ERROR: DATABASE_URI is not set in the environment." >&2
  exit 2
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

for p in .next/standalone .next/static package.json package-lock.json payload.config.ts; do
  if [ ! -e "$p" ]; then
    echo "ERROR: missing $p. Run 'npm run build' first." >&2
    exit 2
  fi
done

# Payload needs a secret to load the config. Use a throwaway value if absent.
export PAYLOAD_SECRET="${PAYLOAD_SECRET:-r1-spike-throwaway-secret}"

TMP="$(mktemp -d "${TMPDIR:-/tmp}/hsb-r1.XXXXXX")"
cleanup() {
  if [ "${KEEP_TMP:-0}" != "1" ]; then
    rm -rf "$TMP"
  fi
}
trap cleanup EXIT

echo "Temp directory: $TMP"

# 1. Standalone server, static assets, public files.
cp -R .next/standalone/. "$TMP/"
mkdir -p "$TMP/.next"
cp -R .next/static "$TMP/.next/static"
if [ -d public ]; then cp -R public "$TMP/public"; fi

# 2. Sources the Payload CLI needs to load the config, plus migrations.
for item in payload.config.ts tsconfig.json collections globals lib migrations; do
  if [ -e "$item" ]; then
    rm -rf "$TMP/$item"
    cp -R "$item" "$TMP/$item"
  fi
done
mkdir -p "$TMP/migrations"

# 3. Production node_modules only (replaces the traced subset from standalone).
# package.json is copied as-is, so it keeps "type": "module" (required: the
# Payload CLI under swc fails on the CommonJS-vs-ESM named exports otherwise).
cp package.json package-lock.json "$TMP/"
rm -rf "$TMP/node_modules"
(cd "$TMP" && npm ci --omit=dev --no-audit --no-fund)

# The Payload CLI loads the TypeScript config through swc (--use-swc) because the
# default tsx loader crashes on Node 24. @swc-node/register is a runtime
# dependency in package.json, so `npm ci --omit=dev` already installs it.

# 4. Run migrate with the Payload CLI.
echo "Running: node node_modules/payload/bin.js migrate --use-swc"
set +e
(cd "$TMP" && node node_modules/payload/bin.js migrate --use-swc) 2>&1 | tail -n 30
STATUS=${PIPESTATUS[0]}
set -e

echo "Exit code: $STATUS"
if command -v du >/dev/null 2>&1; then
  echo "Temp directory size:"
  du -sh "$TMP"
fi
if [ "${KEEP_TMP:-0}" = "1" ]; then
  echo "Kept: $TMP"
fi
exit "$STATUS"
