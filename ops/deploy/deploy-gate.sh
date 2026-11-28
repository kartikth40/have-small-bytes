#!/usr/bin/env bash
# Forced-command gate for the CI deploy key. Install once, by the owner, as
# /opt/hsb/shared/bin/deploy-gate.sh (mode 755, owner hsb), and reference it in
# /home/hsb/.ssh/authorized_keys on the line holding the deploy public key:
#
#   restrict,command="/opt/hsb/shared/bin/deploy-gate.sh" ssh-ed25519 AAAA... hsb-ci-deploy
#
# `restrict` disables port, agent and X11 forwarding and PTY allocation. The gate permits exactly two
# requests and rejects everything else:
#   scp -t /opt/hsb/releases/incoming/<timestamp>.tgz     (CI copies the Release; legacy scp protocol, `scp -O`)
#   deploy <timestamp>                                     (unpack the Release and run its deploy.sh)
# <timestamp> must look like 20261121-093000.
# This file changes rarely. deploy.sh itself comes from the Release that is being deployed.
set -euo pipefail
set +x

ROOT="${HSB_ROOT:-/opt/hsb}"
CMD="${SSH_ORIGINAL_COMMAND:-}"
TS_RE='[0-9]{8}-[0-9]{6}'

if [[ "$CMD" =~ ^scp\ -t\ (--\ )?($ROOT/releases/incoming/$TS_RE\.tgz)$ ]]; then
  mkdir -p "$ROOT/releases/incoming"
  exec scp -t "${BASH_REMATCH[2]}"
fi

if [[ "$CMD" =~ ^deploy\ ($TS_RE)$ ]]; then
  TS="${BASH_REMATCH[1]}"
  ARCHIVE="$ROOT/releases/incoming/$TS.tgz"
  RELEASE="$ROOT/releases/$TS"
  [ -f "$ARCHIVE" ] || { echo "ERROR: no archive for $TS" >&2; exit 1; }
  [ ! -e "$RELEASE" ] || { echo "ERROR: Release $TS already exists" >&2; exit 1; }
  mkdir -p "$RELEASE"
  if ! tar -xzf "$ARCHIVE" -C "$RELEASE"; then
    rm -rf "${ROOT:?}/releases/${TS:?}"
    echo "ERROR: unpacking $TS failed. current is unchanged." >&2
    exit 1
  fi
  rm -f "$ARCHIVE"
  exec bash "$RELEASE/ops/deploy/deploy.sh" "$TS"
fi

echo "ERROR: command not permitted" >&2
exit 126
