# Server-loss recovery runbook (Requirement 16.10)

**Recovery time target: 2 hours** from the decision to restore until the site serves requests. **Recovery point: 24 hours** (nightly backup). Rehearse this at least once every 12 months and record the date and the time taken in `docs/infrastructure.md`.

The shared VPS also hosts another project. This runbook covers the blog only. If the whole VPS is lost, the other project has its own recovery.

## What you need before you start

- The private infrastructure repository: `/etc/nginx` copy, `ops/pm2/ecosystem.config.cjs`, crontabs, redacted `.env.example` (Requirement 16.7).
- The password manager: every value of `/opt/hsb/shared/.env` (including `PAYLOAD_SECRET`, `CRON_SECRET`, `PREVIEW_SECRET`, the database password), the `age` private key, the Backup_Destination read credentials, SSH deploy key.
- Backup_Destination access (OI-4). **Until the owner chooses a destination, there is nothing to restore from. Record this risk in `docs/infrastructure.md`.**
- The repository (GitHub) and its latest CI-built Release, or a new CI run on `main`.

## Steps

1. **Server.** On a replacement or rebuilt VPS (same or any Ubuntu with the same Postgres major version 17): create the sudo user, harden SSH (`ops/runbooks/hardening.md`, sections 5 to 7), install nginx, PostgreSQL 17, certbot, `age`, and the uploader used by `BACKUP_UPLOAD_CMD`.
2. **User and Node.** Create user `hsb`, install Node through nvm (`ops/runbooks/node-on-vps.md`), install PM2 and register `pm2 startup systemd -u hsb --hp /home/hsb`.
3. **Directories.** `install -d -o hsb -g hsb /opt/hsb/{releases,shared,shared/media,shared/logs,shared/bin}` and `install -d -o hsb -g hsb -m 700 /opt/hsb/shared/backups-tmp`.
4. **Recreate role and database.** As postgres:
   ```sql
   CREATE ROLE hsb LOGIN CONNECTION LIMIT 15;
   \password hsb
   ALTER ROLE hsb SET statement_timeout = '15s';
   CREATE DATABASE hsb OWNER hsb;
   REVOKE CONNECT ON DATABASE hsb FROM PUBLIC;
   GRANT CONNECT ON DATABASE hsb TO hsb;
   ```
   Put the same password into the password manager entry, `/opt/hsb/shared/.env` and `/home/hsb/.pgpass`.
5. **Restore the database.** Download the newest `db-YYYYMMDD.dump.age` from the destination (read credentials), then:
   ```bash
   age -d -i /secure/path/age-identity.txt -o /tmp/db.dump db-YYYYMMDD.dump.age
   sudo -u postgres pg_restore --no-owner --role=hsb -d hsb /tmp/db.dump
   shred -u /tmp/db.dump 2>/dev/null || rm -f /tmp/db.dump
   ```
   The database dump was taken from the same Postgres major version. A dump from a newer major version must not be restored into 17.
6. **Restore media.** Download the newest `media-full-YYYYMMDD.tar.gz.age` and every incremental `media-YYYYMMDD.tar.gz.age` dated after it. Decrypt and extract in date order into `/opt/hsb/shared/media` as `hsb`:
   ```bash
   for f in media-full-*.age media-2*.age; do age -d -i /secure/path/age-identity.txt "$f" | tar -xzf - -C /opt/hsb/shared/media; done
   ```
   (Check the order of the glob: the full archive first, then incrementals oldest to newest.) Media files are content-named and never change, so a later archive never overwrites different content.
7. **Environment file.** Write `/opt/hsb/shared/.env` (mode 600, owner `hsb`) from the password manager. Do not paste it into chat or tickets.
8. **Release.** Re-run the deploy workflow on `main` (or copy the last Release tarball to `/opt/hsb/releases/<timestamp>` and run `/opt/hsb/shared/bin/deploy.sh <timestamp>`). The deploy runs `payload migrate` (nothing to apply when the dump is current) and checks `/api/health`.
9. **nginx and TLS.** Restore the vhost and snippets from the infrastructure repository with `ops/nginx/install.sh`. Issue a certificate (`ops/runbooks/tls-certificate.md`), or restore `/etc/letsencrypt` if you kept a copy. Point DNS to the new server if the address changed (low TTL helps).
10. **Cron and scripts.** Install the scripts in `/opt/hsb/shared/bin`, load `ops/cron/crontab.example` for `hsb`, and set up `pm2-logrotate` (`ops/pm2/pm2-logrotate.md`).
11. **Verify.** `curl -fsS https://blog.kartikthakur.dev/api/health`, then the home page, an Article page, a category page, an image under `/media/`, and `/admin` login. Run the monitor check. Then follow the post-deploy 15-minute watch in `ops/runbooks/go-live.md`.
12. **Record.** Note the start time, end time and what went wrong, and run `ops/backup/backup.sh` once by hand to confirm backups work on the new server.

## Time budget (guide)

| Step | Minutes |
|---|---|
| 1 to 3 Server, user, Node | 30 |
| 4 to 6 Database and media restore | 30 |
| 7 to 10 Env, release, nginx, TLS, cron | 40 |
| 11 to 12 Verify, record | 20 |

Total about 2 hours. If a rehearsal takes longer, shorten the slowest step or move work into preparation (for example a pre-built server image kept as notes).
