# Node.js for user `hsb` on the VPS (OI-7, Requirements 14.12, 20.10, 20.11, 20.14)

The Node version on the VPS for `hsb` is unknown today. It must satisfy the Payload 3.94.1 engines range `^22.23.5 || ^24.22.3 || >=26.13.1` (the local machine runs 24.22.3, and CI uses `.nvmrc`). Production deployment is blocked until `node -v` for `hsb` is inside that range.

The other project uses the system Node. **Do not install, upgrade or remove the system Node, and do not use `apt install nodejs`, NodeSource or `n`.** Node for `hsb` lives in `/home/hsb/.nvm` and nothing else sees it.

## Before

As root, save the other project's state (the `snapshot` function is in `ops/runbooks/hardening.md`, section 0):

```bash
command -v node; node -v; npm -v        # root's Node (system Node)
pm2 list --no-color                     # other project's PM2 apps: names, status, restarts
```
Write these down or run `snapshot before-node`.

## Install nvm and Node for `hsb`

Run as `hsb` (`sudo -iu hsb`). Read the nvm install script before running it. Use the release tag the nvm README shows as current, and replace `<tag>` below:

```bash
curl -fsSL -o /tmp/nvm-install.sh https://raw.githubusercontent.com/nvm-sh/nvm/<tag>/install.sh
less /tmp/nvm-install.sh                # read it
bash /tmp/nvm-install.sh                # writes to /home/hsb/.nvm and /home/hsb/.bashrc only
source ~/.nvm/nvm.sh
nvm install 24.22.3                     # or the exact version in .nvmrc, inside the engines range
nvm alias default 24.22.3
node -v                                 # must print a version inside the engines range
which node                              # /home/hsb/.nvm/versions/node/v24.22.3/bin/node
npm install -g pm2
```
Use fnm instead if you prefer it. The requirement is a per-user manager under `/home/hsb`.

## cron and systemd need the path

- `pm2 startup systemd -u hsb --hp /home/hsb` embeds the nvm Node path in `pm2-hsb.service`. Re-run the command after every Node version change (`pm2 unstartup systemd` for hsb's unit only, then `pm2 startup ...`, then `pm2 save`).
- Set `PATH=/home/hsb/.nvm/versions/node/<version>/bin:...` at the top of the `hsb` crontab (`ops/cron/crontab.example`).
- Deploy scripts that run over SSH must call `source ~/.nvm/nvm.sh` or use the absolute Node path. Non-interactive SSH shells do not load `.bashrc`.

## After

```bash
node -v; command -v node; npm -v        # as root: unchanged from "Before"
pm2 list --no-color                     # as root: other project's apps unchanged (names, status, restart counts)
sudo -iu hsb bash -lc 'node -v'         # inside the engines range
```
Run `snapshot after-node` and diff against `before-node`. Report to the owner: `node -v` for `hsb`, and the before and after Node version and PM2 list of the other project (task 15.16).

## Upgrading later

Install the new version next to the old one (`nvm install <version>`), set the alias, re-register the PM2 startup, `pm2 reload hsb-web --update-env`, and verify `/api/health`. Check the other project again.

## If the range is not met

Do not deploy. Install a version inside the range through nvm. If the `hsb` user cannot get one (for example no network), report to the owner. Do not change the system Node as a shortcut.
