# PM2 log rotation (Requirement 17.4)

Run as user `hsb`, with the Node of `hsb` on PATH (see `ops/runbooks/node-on-vps.md`). This installs the module into hsb's own PM2 daemon only. The other project's PM2 is not touched.

```bash
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 14
pm2 set pm2-logrotate:rotateInterval '0 0 * * *'
pm2 set pm2-logrotate:compress true
pm2 save
```

`max_size 10M` rotates when a log reaches 10 MB, and `rotateInterval '0 0 * * *'` rotates at midnight, so each log rotates daily or at 10 MB, whichever comes first. `retain 14` keeps at most 14 rotated files per log.

Note: pm2-logrotate checks size on a timer (`workerInterval`, default 30 s), so a log can exceed 10 MB briefly.

## Verify

```bash
pm2 conf pm2-logrotate        # shows max_size 10M, retain 14, rotateInterval 0 0 * * *
pm2 list                      # pm2-logrotate is "online" next to hsb-web
ls -lh /opt/hsb/shared/logs/  # hsb-web.out-0.log and hsb-web.err-0.log (PM2 adds the process id), rotated .gz copies
```

Force one rotation to test: `pm2 trigger pm2-logrotate rotate`, then list the logs directory again.

The log paths come from `ops/pm2/ecosystem.config.cjs` (`/opt/hsb/shared/logs/hsb-web.out.log` and `.err.log`; PM2 writes them as `hsb-web.out-0.log` and `hsb-web.err-0.log`). The cron scripts write `run-jobs.log`, `trend-cron.log` and `backup.log` in the same directory. Those are small, but they are not rotated by pm2-logrotate (it handles PM2 app logs only). Add them to a user-level logrotate rule or truncate them yearly.
