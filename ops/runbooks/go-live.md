# Go-live runbook (Requirements 17.6, 17.7, 18.14, 21.9 to 21.11, 21.13 to 21.15)

Go-live is declared complete only when every gate and every checklist item below passes. The owner runs this after a Release is deployed by the CI pipeline.

## Gates (all must be true before you start the checklist)

| Gate | Evidence | Source |
|---|---|---|
| Backup_Destination configured and one Restore_Drill passed (or a written waiver naming the date and the accepted risk) | `restore-drills.log` PASS entry, or the waiver text | 16.13, 21.13 |
| TLS certificate issued for `blog.kartikthakur.dev`; nginx serves it; the other project's certificate and site unchanged | `ops/runbooks/tls-certificate.md` section 6 | 15.14, 21.15 |
| `node -v` for `hsb` is inside the Payload engines range | output recorded | 20.11, 21.15 |
| Memory measured locally and on the VPS against the 0.9 GB budget, both recorded | `ops/runbooks/memory-measurement.md` | 18.15, 21.15 |
| Hardening (`ops/runbooks/hardening.md`) done, backups scheduled, monitor active | evidence table in that runbook | 21.9 |
| Reader features stay `FEATURE_READERS=false` until SPF, DKIM and DMARC for `kartikthakur.dev` with Resend are verified (OI-3) | owner confirmation | 21.14 |

## Go_Live_Checklist

Run against `https://blog.kartikthakur.dev`. Mark each item pass or fail with the time.

| # | Item | Check |
|---|---|---|
| 1 | Health | `curl -fsS https://blog.kartikthakur.dev/api/health` returns 200 and `{"status":"ok"}` |
| 2 | Home page | `/` returns 200 and shows the lead story (or the empty state when there are no articles) |
| 3 | Article page | open a published article at `/post/<slug>`: 200, images load from `/media/`, no console errors |
| 4 | Category page | open `/category/<slug>` for one category: 200 |
| 5 | Sitemap | `/sitemap.xml` returns 200 and lists the article |
| 6 | RSS feed | the feed URL returns 200 with valid XML |
| 7 | Sign-in | sign in as a Reader (**reader items need reader features on, so they pass only after OI-3 closes and task 15.22 is done**) |
| 8 | Comment | post a comment as a Reader and see it appear |
| 9 | Like | like an article and see the count change |

Items 7 to 9 stay not applicable while `FEATURE_READERS=false`. Record that go-live is then "without reader features" and run them after task 15.22.

If **any** item fails, go-live has failed: roll back (below).

## 15-minute post-deploy monitoring (17.6)

Start the timer when the health check passes. For the full 15 minutes all of the following must hold:

```bash
sudo -iu hsb pm2 list                                   # hsb-web status online (check every minute)
sudo -iu hsb pm2 jlist | grep -o '"restart_time":[0-9]*'   # restart count stays 0 (value at deploy start is the reference)
grep -i 'error' /opt/hsb/shared/logs/hsb-web.err*.log | tail -20   # no ERROR entries related to the change
curl -fsS -m 10 https://blog.kartikthakur.dev/api/health          # keep answering 200
```
A shell loop that checks once a minute is fine: `for i in $(seq 15); do sudo -iu hsb pm2 list --no-color | grep hsb-web; sleep 60; done`.

The deployment is healthy only if status is `online`, the restart count is 0 and the log has no related ERROR entries for the whole 15 minutes. Also glance at `/opt/hsb/shared/trend.log` (free memory and swap) and the uptime monitor.

## Rollback (15.9, 17.7, 21.11)

The deploy script rolls back by itself when the health check fails. When a problem shows later, in the 15-minute window or in the checklist:

```bash
ls -1t /opt/hsb/releases | head -3                       # newest first; current is the first, the previous one is the second
readlink /opt/hsb/current
prev=/opt/hsb/releases/<previous-timestamp>
ln -sfn "$prev" /opt/hsb/current.new && mv -T /opt/hsb/current.new /opt/hsb/current
sudo -iu hsb pm2 reload hsb-web --update-env
```
Then confirm within 5 minutes that `/` and `/api/health` return 2xx:
```bash
curl -s -o /dev/null -w '%{http_code}\n' https://blog.kartikthakur.dev/
curl -s -o /dev/null -w '%{http_code}\n' https://blog.kartikthakur.dev/api/health
```
Migrations are written expand-only, so the previous Release runs on the migrated schema (15.11). If the problem is in data, restore the `pre-<timestamp>.dump` taken by the deploy from `/opt/hsb/shared/backups-tmp` (kept 7 days) with `pg_restore --clean --if-exists --no-owner -d hsb`, and tell the owner first because it loses data written since the deploy.

If there is no previous Release, the deploy reports "no rollback target": fix forward or restore the database dump and redeploy.

## Record

Date and time, Release timestamp, checklist results, the 15-minute outcome, and any rollback. Keep it in the private infrastructure repository. Report to the owner (task 15.23).
