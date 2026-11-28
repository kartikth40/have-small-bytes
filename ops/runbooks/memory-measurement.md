# Memory measurement (Requirement 18.7, 18.15)

Budget: at expected load (up to 5 concurrent readers and 1 concurrent admin session) the HSB site adds at most **0.9 GB** of resident memory, measured as the sum of resident memory of all HSB processes, including the database share, over a 15-minute window. The value is unmeasured today. Production go-live needs one measurement locally and one on the VPS, both recorded.

## On the VPS

Script: `ops/scripts/measure-rss.sh` (run as `hsb`, or as root if the `postgres` processes must be inspected).

```bash
/opt/hsb/shared/bin/measure-rss.sh            # 15 minutes, one sample every 10 seconds
```
It sums the RSS of the `hsb-web` process tree and the share of `postgres` backend processes that serve database `hsb`, and prints the average and peak in MB. Settings are in the script header (`SAMPLE_SECONDS`, `DURATION_SECONDS`, `PM2_APP`, `DB_NAME`).

Generate the load while it runs:
1. Open 5 reader sessions: browse the home page, article pages and category pages, use search (a script with `curl` in a loop over 5 URLs with 5 parallel workers is enough).
2. Keep 1 admin session open in `/admin`: edit an article, open the live preview, upload one image.
3. Leave the monitor and the cron jobs running as in production.

Also record `free -m` before and after, and the swap use.

## Locally

Run the production build locally (`npm run build`, then `npm run start`, with the local `hsb_dev` database) and run the same load. On Windows, use Task Manager or `Get-Process node | Measure-Object WorkingSet64 -Sum` for the Node process and the `postgres` processes of the database. Local numbers differ from Linux numbers, so they are an upper-bound estimate only.

## Record

Write both measurements (average and peak, date, load used, Node and Postgres versions) in `docs/infrastructure.md`, section "Memory measurements", and compare each with 0.9 GB.

## If the result is over budget

Confirm `NODE_OPTIONS=--max-old-space-size=512` and `max_memory_restart: '700M'` apply (`pm2 show hsb-web`). Check Postgres `shared_buffers` and the Payload pool size (`max` 10). Lower the pool or the Postgres memory settings before concluding that a second VPS is needed. The trigger to move is in Requirement 17.5: swap above 50% or available memory below 800 MB for 15 minutes in `trend.log`.
