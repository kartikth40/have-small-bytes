#!/usr/bin/env bash
# Install the HSB nginx configuration (design section 10, Requirement 14.9).
# Run as root on the VPS from the repository's ops/nginx directory (or a Release):
#   sudo bash ops/nginx/install.sh
#
# 1. Backs up /etc/nginx to /etc/nginx.bak-<timestamp>.
# 2. Copies the vhost and snippets (only hsb-* files; the other project's files are untouched).
# 3. Runs `nginx -t`. Reloads only when it passes. Otherwise restores the backup and exits non-zero.
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "ERROR: run as root (sudo)." >&2
  exit 2
fi

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NGINX_DIR="${NGINX_DIR:-/etc/nginx}"
SITE=blog.kartikthakur.dev.conf
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP="${NGINX_DIR}.bak-${STAMP}"

for f in "$SRC/$SITE" "$SRC"/snippets/hsb-*.conf; do
  [ -f "$f" ] || { echo "ERROR: missing $f" >&2; exit 2; }
done
if [ ! -f "$NGINX_DIR/hsb.htpasswd" ]; then
  echo "ERROR: $NGINX_DIR/hsb.htpasswd is missing. Create it first: htpasswd -B -c $NGINX_DIR/hsb.htpasswd <user>" >&2
  exit 2
fi
if [ ! -f /etc/letsencrypt/live/blog.kartikthakur.dev/fullchain.pem ]; then
  echo "ERROR: no certificate for blog.kartikthakur.dev yet. See ops/runbooks/tls-certificate.md." >&2
  exit 2
fi

echo "Backing up $NGINX_DIR to $BACKUP"
cp -a "$NGINX_DIR" "$BACKUP"

restore() {
  echo "Restoring $NGINX_DIR from $BACKUP" >&2
  rm -rf "$NGINX_DIR"
  cp -a "$BACKUP" "$NGINX_DIR"
}

mkdir -p "$NGINX_DIR/sites-available" "$NGINX_DIR/sites-enabled" "$NGINX_DIR/snippets"
install -m 644 "$SRC/$SITE" "$NGINX_DIR/sites-available/$SITE"
for f in "$SRC"/snippets/hsb-*.conf; do
  install -m 644 "$f" "$NGINX_DIR/snippets/$(basename "$f")"
done
ln -sfn "$NGINX_DIR/sites-available/$SITE" "$NGINX_DIR/sites-enabled/$SITE"

if nginx -t; then
  systemctl reload nginx
  echo "nginx reloaded. Backup kept at $BACKUP"
else
  echo "ERROR: nginx -t failed." >&2
  restore
  if nginx -t; then
    echo "Previous configuration restored and valid. Nothing was reloaded." >&2
  else
    echo "ERROR: restored configuration also fails nginx -t. Inspect $BACKUP manually." >&2
  fi
  exit 1
fi
