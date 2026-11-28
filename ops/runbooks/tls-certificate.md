# TLS certificate for `blog.kartikthakur.dev` (Requirement 15.14)

The only certificate on the VPS belongs to the other project. Issue a separate certificate for the blog host and leave the other one untouched. Go-live is not complete until nginx serves the blog host with its own certificate.

Prerequisites: the DNS A record of `blog.kartikthakur.dev` points to the VPS (if Cloudflare proxies it, see the last section), and ports 80 and 443 are open in `ufw`.

## 1. Baseline for the other project

As root:
```bash
certbot certificates                                         # note the other project's certificate name and expiry
sha256sum /etc/letsencrypt/live/*/fullchain.pem
sha256sum /etc/nginx/sites-available/*                       # other project's vhost
curl -s -o /dev/null -m 20 -w '%{http_code}\n' <OTHER_URL>
```

## 2. Back up nginx and install the blog vhost on port 80

```bash
cp -a /etc/nginx /etc/nginx.bak-$(date +%Y%m%d-%H%M%S)
```
Install the repository's nginx configuration with `ops/nginx/install.sh`, or for the first issue create a port 80 server block that answers the challenge:
```nginx
server {
    listen 80;
    server_name blog.kartikthakur.dev;
    location /.well-known/acme-challenge/ { root /var/www/html; }
    location / { return 301 https://$host$request_uri; }
}
```
Run `nginx -t` and reload only when it passes. The `ssl_certificate` lines in the 443 block of the blog vhost cannot load a file that does not exist yet, so if the vhost already contains the 443 block, issue the certificate first (next step, `certonly`) before reloading it.

## 3. Issue the certificate for the blog host only

```bash
certbot certonly --webroot -w /var/www/html -d blog.kartikthakur.dev
certbot certificates      # a new entry "blog.kartikthakur.dev" next to the other project's, which is unchanged
```
Use `certonly` with `--webroot` so certbot never edits any vhost. Do not use `--nginx` or `--redirect`, and do not pass `--expand` or `--cert-name` of the other certificate.

## 4. Enable it in nginx

The blog vhost uses `/etc/letsencrypt/live/blog.kartikthakur.dev/fullchain.pem` and `privkey.pem`. Then:
```bash
nginx -t && systemctl reload nginx        # reload only when the test passes; otherwise restore the backup from step 2
```

## 5. Renewal

The certbot package installs a systemd timer. Check it and run a dry run for the blog certificate only:
```bash
systemctl list-timers | grep certbot
certbot renew --dry-run --cert-name blog.kartikthakur.dev
```
Optional deploy hook so nginx reloads after renewal: put a script in `/etc/letsencrypt/renewal-hooks/deploy/` that runs `nginx -t && systemctl reload nginx`. Check first that the other project does not already have its own hook there.

## 6. Verify

```bash
echo | openssl s_client -connect blog.kartikthakur.dev:443 -servername blog.kartikthakur.dev 2>/dev/null | openssl x509 -noout -subject -issuer -dates
curl -sI https://blog.kartikthakur.dev/ | head -5
```
The subject is `blog.kartikthakur.dev`. Then repeat the baseline: the other project's certificate checksum, vhost checksum and HTTP status are unchanged. Report to the owner (task 15.16).

## If Cloudflare proxies the host

Use a Cloudflare Origin certificate or set the record to "DNS only" for the first issue, because the HTTP challenge must reach the VPS. Cloudflare is optional, and the blog works the same without it (Requirement 18.3).
