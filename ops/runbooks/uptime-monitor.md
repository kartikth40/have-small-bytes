# Uptime monitor (Requirements 17.1, 17.2)

The monitor is an external service on a free plan (Free_Allowance, subject to change). The service is not chosen yet. UptimeRobot, Better Stack and Freshping each offer a free tier today, and any service that meets the settings below works. Record the chosen service and its limits in `docs/infrastructure.md`.

## Monitors to create

| Name | URL | Method | Interval | Timeout |
|---|---|---|---|---|
| hsb-home | `https://blog.kartikthakur.dev/` | GET | 5 minutes or less | 30 seconds |
| hsb-health | `https://blog.kartikthakur.dev/api/health` | GET | 5 minutes or less | 30 seconds |

- A check fails on any non-2xx response or when no response arrives within 30 seconds.
- Alert after two failed checks in a row. The alert must reach the owner within 60 seconds of the second failure, so use a channel that is fast (email plus a phone push or SMS if the free plan has one).
- Many free plans have a 5-minute minimum interval. Do not choose a longer interval.
- `/api/health` returns `200` with `{"status":"ok"}` when the database answers within 3 seconds, otherwise `503`.

## Verify after setup

1. Both monitors show "up".
2. Test the alert path: pause the app (`pm2 stop hsb-web` as `hsb`), wait for two failed checks, confirm the alert arrives, then `pm2 start hsb-web` and confirm recovery. Do this in a quiet moment and note the time to alert.
3. Record the date, the service name, the interval and the measured time to alert in `docs/infrastructure.md`.

## Notes

- The monitor sees the public site only. Swap, memory and disk trends come from `trend.log` (`ops/cron/trend.sh`), not from the monitor.
- Do not give the monitor admin credentials. Neither URL needs them.
