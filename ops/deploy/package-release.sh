#!/usr/bin/env bash
# Package a Release (design section 10, D-8, spike R-1). Runs in CI after `npm run build`,
# never on the VPS (Requirement 15.4).
#
# Contents of release.tgz (all at the archive root):
#   server.js, .next/ (standalone server), .next/static, public/
#   payload.config.ts, tsconfig.json, payload-types.ts and the source directories the Payload CLI
#   imports (blocks, collections, globals, jobs, lib, server, components, types), migrations/,
#   scripts/ (seed). Keep this list in step with the top-level imports of payload.config.ts.
#   package.json (keeps "type": "module") and package-lock.json
#   node_modules: `npm ci --omit=dev` (R-1, about 900 MB; @swc-node/register is a runtime dependency)
#   ops/pm2, ops/deploy (scripts the VPS runs for this Release)
#
# The migration command from the Release is:
#   node node_modules/payload/bin.js migrate --use-swc
#
# Slimmer variant (follow-up, NOT implemented): keep only the standalone-traced node_modules for
# the server and a separate tools/node_modules for the CLI. It saves disk but is unproven for
# Payload's CLI under swc. R-1 measured the full install at 901 MB; 3 retained Releases fit the VPS.
#
# Usage: bash ops/deploy/package-release.sh [output.tgz]     (default: ./release.tgz)
# Environment: none required. Never reads .env files.
set -euo pipefail
set +x

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

OUT="${1:-$ROOT/release.tgz}"
case "$OUT" in /*) ;; *) OUT="$ROOT/$OUT" ;; esac

for p in .next/standalone/server.js .next/static package.json package-lock.json payload.config.ts migrations; do
  if [ ! -e "$p" ]; then
    echo "ERROR: missing $p. Run 'npm run build' first." >&2
    exit 2
  fi
done

STAGE="$(mktemp -d "${TMPDIR:-/tmp}/hsb-release.XXXXXX")"
trap 'rm -rf "$STAGE"' EXIT

# 1. Standalone server, static assets, public files.
cp -R .next/standalone/. "$STAGE/"
mkdir -p "$STAGE/.next"
cp -R .next/static "$STAGE/.next/static"
if [ -d public ]; then
  rm -rf "$STAGE/public"
  cp -R public "$STAGE/public"
fi

# 2. Sources the Payload CLI needs to load the config, plus migrations.
for item in payload.config.ts payload-types.ts tsconfig.json flags.env blocks collections globals jobs lib server components types migrations scripts; do
  if [ -e "$item" ]; then
    rm -rf "$STAGE/$item"
    cp -R "$item" "$STAGE/$item"
  fi
done

# 3. Scripts the VPS runs for this Release.
#    All of ops/ ships, so nothing has to be copied to the VPS by hand: deploy.sh installs the
#    cron and backup scripts into shared/bin, and nginx/logrotate files are read from current/ops.
rm -rf "$STAGE/ops"
cp -R ops "$STAGE/ops"
rm -rf "$STAGE/ops/spikes"

# 4. Production node_modules (replaces the traced subset). package.json is copied unchanged so
#    "type": "module" stays, which the Payload CLI needs under swc.
cp package.json package-lock.json "$STAGE/"
rm -rf "$STAGE/node_modules"
(cd "$STAGE" && npm ci --omit=dev --no-audit --no-fund --loglevel=error)

# 5. Safety: no env files or secrets in the archive.
find "$STAGE" -maxdepth 1 -name '.env*' -exec rm -f {} +

# 6. Archive. `npm ci` already produced symlinks under node_modules/.bin; tar keeps them.
#    mktemp -d creates the stage as 0700 and tar records that mode for the archive root, which
#    would make every unpacked Release unreadable for nginx (it serves .next/static directly).
chmod 755 "$STAGE"
mkdir -p "$(dirname "$OUT")"
tar -czf "$OUT" -C "$STAGE" .
echo "Release archive: $OUT"
if command -v du >/dev/null 2>&1; then du -sh "$OUT" | cut -f1 | sed 's/^/Archive size: /'; fi
