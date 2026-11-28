# Server hardening runbook (Requirement 14)

**Priority: lowest operational work. Required before public launch.** It blocks no phase before Phase 7 (Requirement 14.11). Do it in a maintenance window agreed with the owner of the other project ("shipmethisjob"), after the blog runs on the VPS.

Hosts and names used below: VPS `<VPS_IP>`, blog host `blog.kartikthakur.dev`, blog user `hsb`, blog database and role `hsb`, other project URL `<OTHER_URL>`, other project database `<OTHER_DB>`, other project role `<OTHER_ROLE>`. Replace the placeholders. Never paste passwords or tokens into this file, a ticket or a chat.

## Rules for the whole runbook

1. Take the **baseline** (section 0) before any change and the **after** snapshot at the end of every section that changes something shared. Compare with `diff`.
2. Change one thing at a time. Each section has a revert command. Use it as soon as a check for the other project fails.
3. Never run `pm2 kill`, `pm2 unstartup`, `pm2 delete all`, `ufw reset`, `ufw disable`, `systemctl restart nginx` or `dropdb` for anything that belongs to the other project.
4. Keep one root or sudo SSH session open while you change SSH, ufw or Postgres access.
5. Known state today: Postgres listens on all interfaces with `ufw` blocking 5432. Both the blog and the other project run PM2 as **root**. Section 4 and section 1 change those, and only after the checks that say the other project is not affected.

## 0. Baseline snapshot of the other project

Run as root. The output goes to a file that stays on the server, in a root-only directory. It contains no secrets (the connection-string check masks credentials).

```bash
install -d -m 700 /root/hsb-hardening
snapshot() {
  out="/root/hsb-hardening/$1.txt"
  {
    echo "== time";            date -u +%FT%TZ
    echo "== node (root)";     command -v node; node -v; npm -v
    echo "== pm2 (root)";      pm2 list --no-color
    echo "== pm2 services";    systemctl list-units --type=service --no-legend 'pm2*'
    echo "== listening";       ss -ltnp
    echo "== ufw";             ufw status verbose
    echo "== nginx test";      nginx -t 2>&1
    echo "== nginx enabled";   ls -l /etc/nginx/sites-enabled/
    echo "== other vhost + certs checksums"
    sha256sum /etc/nginx/sites-available/* 2>/dev/null
    find /etc/letsencrypt/live -maxdepth 2 -name fullchain.pem -exec sha256sum {} \; 2>/dev/null
    echo "== other project HTTP status"
    curl -s -o /dev/null -m 20 -w '%{http_code}\n' "<OTHER_URL>"
    echo "== postgres connections (no passwords)"
    sudo -u postgres psql -X -At -c "select datname, usename, coalesce(client_addr::text,'socket'), count(*) from pg_stat_activity where datname is not null group by 1,2,3 order by 1,2,3"
    echo "== postgres settings"
    sudo -u postgres psql -X -At -c "show listen_addresses" -c "show port"
  } >"$out" 2>&1
  echo "wrote $out"
}
snapshot before
```

Compare later with: `snapshot after-<section>; diff /root/hsb-hardening/before.txt /root/hsb-hardening/after-<section>.txt`. Differences that are expected: the time line, connection counts, and anything in the section you just changed. The other project's Node path and version, its PM2 list (names, status, restart counts), its vhost and certificate checksums and its HTTP status must stay the same.

## 1. PM2 under systemd as user `hsb` (14.1)

Goal: `hsb-web` runs under unprivileged user `hsb` with its own PM2 daemon, and starts after a reboot within 120 seconds. The other project keeps its own root PM2.

1. Create the user without sudo and without a password login:
   ```bash
   id hsb || adduser --disabled-password --gecos "" hsb
   id hsb          # verify: groups must NOT include sudo, admin or wheel; uid must not be 0
   ```
2. Install Node for `hsb` through nvm, as described in `ops/runbooks/node-on-vps.md`. Do not touch the system Node. Re-run `snapshot after-node` and diff.
3. Install PM2 for `hsb` (a per-user global of the nvm Node): `sudo -iu hsb bash -lc 'npm install -g pm2'`.
4. Create the release directories (owned by `hsb`): `install -d -o hsb -g hsb -m 755 /opt/hsb /opt/hsb/releases /opt/hsb/shared /opt/hsb/shared/logs /opt/hsb/shared/bin`, and `install -d -o hsb -g hsb -m 700 /opt/hsb/shared/backups-tmp`. The media directory is `/opt/hsb/shared/media` (owned by `hsb`, mode 755).
5. Register the systemd unit for hsb's own PM2 daemon. Run the `pm2 startup` command as `hsb`, then run the `sudo env PATH=... pm2 startup systemd -u hsb --hp /home/hsb` line it prints as root:
   ```bash
   sudo -iu hsb bash -lc 'pm2 startup systemd -u hsb --hp /home/hsb'
   # run the printed "sudo env PATH=... pm2 startup systemd -u hsb --hp /home/hsb" line as root
   systemctl status pm2-hsb --no-pager
   ```
   The unit is `pm2-hsb.service`. The other project's root unit (`pm2-root.service`) is not changed by this.
6. Start the app as `hsb` from the current release and save: `sudo -iu hsb bash -lc 'cd /opt/hsb/current && pm2 start /opt/hsb/current/ops/pm2/ecosystem.config.cjs && pm2 save'` (adjust the path of the ecosystem file to where the release keeps it).
7. If a copy of `hsb-web` currently runs in **root's** PM2, remove only that app after the `hsb` copy is healthy and nginx points to 127.0.0.1:3001 (both cannot bind the port, so stop the root copy first and start the `hsb` copy right after, in the maintenance window):
   ```bash
   pm2 list                    # as root: note every app, expect other project apps plus hsb-web
   pm2 delete hsb-web          # as root: this app name only
   pm2 list                    # the other project's apps are unchanged (names, status, restart counts)
   pm2 save                    # as root: stores the list without hsb-web; check the list above first
   ```
   Do not use `pm2 delete all`.
8. Log rotation: `ops/pm2/pm2-logrotate.md`.

**Verify (14.1):**
```bash
ps -o user=,pid=,cmd= -C node | grep -i hsb     # hsb-web processes run as user hsb, not root
sudo -iu hsb pm2 list                           # hsb-web online
curl -fsS http://127.0.0.1:3001/api/health      # {"status":"ok"}
ss -ltnp | grep ':3001'                         # listens on 127.0.0.1 only
```
Then the reboot test (section 8 covers scheduling): after boot, within 120 seconds `sudo -iu hsb pm2 list` shows `hsb-web` online. `snapshot after-pm2` and diff: the other project's PM2 list is unchanged.

**Revert:** `sudo -iu hsb pm2 stop hsb-web`, and start the app again in root's PM2 from the saved ecosystem file. `systemctl disable --now pm2-hsb` if needed.

**The other project still runs PM2 as root.** Moving it to an unprivileged user is the other project's decision. This runbook does not change it. Record it as a known risk in `docs/infrastructure.md`.

## 2. Role and database `hsb` (14.2)

Connect as the postgres superuser: `sudo -u postgres psql`.

```sql
CREATE ROLE hsb LOGIN CONNECTION LIMIT 15;
\password hsb          -- type the password at the prompt; it is not echoed and not saved in shell history
ALTER ROLE hsb SET statement_timeout = '15s';
CREATE DATABASE hsb OWNER hsb;
REVOKE CONNECT ON DATABASE hsb FROM PUBLIC;
GRANT CONNECT ON DATABASE hsb TO hsb;
```

- The limit of 15 stays inside the required range 1 to 20 and leaves room above the application pool (`max` 10 in the Payload Postgres adapter) for `psql`, `pg_dump` and `payload migrate`.
- `statement_timeout` of 15 s is inside 1 000 to 30 000 ms. `pg_dump` disables the timeout for its own session. For `payload migrate` run with `PGOPTIONS='-c statement_timeout=0'` if a migration needs more than 15 s.
- Store the password in the password manager, then in `/opt/hsb/shared/.env` (`DATABASE_URI`, mode 600, owner `hsb`) and in `/home/hsb/.pgpass` (mode 600, line `127.0.0.1:5432:hsb:hsb:<password>`) for the backup scripts. Write these files by editing them on the server, not through shell commands that contain the password.

**Verify:**
```sql
\du hsb
select rolname, rolconnlimit, rolconfig from pg_roles where rolname = 'hsb';   -- 15 and {statement_timeout=15s}
\l hsb                                                                           -- Owner hsb
```
```bash
sudo -iu hsb psql -h 127.0.0.1 -U hsb -d hsb -c 'select 1'     # works (uses ~/.pgpass)
```

## 3. `PUBLIC` CONNECT on the other project's database (14.3)

Check first whether `hsb` can connect to the other project's database, and how the other project connects.

```sql
-- as postgres: which databases can hsb connect to?
select datname, has_database_privilege('hsb', datname, 'CONNECT') as hsb_can_connect
from pg_database where datallowconn order by 1;

-- which role does the other project use, and from where?
select usename, coalesce(client_addr::text, 'socket') as source, count(*)
from pg_stat_activity where datname = '<OTHER_DB>' group by 1, 2;

-- current privileges on the other database (aclitem list)
select datname, datacl from pg_database where datname = '<OTHER_DB>';
```

If `hsb_can_connect` is false for `<OTHER_DB>`, nothing is to be done (record it). If true and the other project connects as `<OTHER_ROLE>` that owns the database or is a superuser, revoke the default privilege. Grant the owner role explicitly first so the grant does not depend on `PUBLIC`:

```sql
GRANT CONNECT ON DATABASE <OTHER_DB> TO <OTHER_ROLE>;
REVOKE CONNECT ON DATABASE <OTHER_DB> FROM PUBLIC;
```

If the other project's connection method does not allow this (for example it connects as a role that has no explicit grant and you cannot change that role), stop and record the finding. Do not revoke.

**Verify:**
```bash
# rejected for hsb: expect "permission denied for database" or a pg_hba rejection
PGPASSFILE=/home/hsb/.pgpass psql -h 127.0.0.1 -U hsb -d <OTHER_DB> -c 'select 1'
curl -s -o /dev/null -m 20 -w '%{http_code}\n' "<OTHER_URL>"        # still the same status as the baseline
sudo -u postgres psql -X -At -c "select usename, count(*) from pg_stat_activity where datname='<OTHER_DB>' group by 1"   # other project's role still connected
```
Also confirm that the other project can open **new** connections: restart nothing, but use a page of it that reads the database (or its own health URL) and check it responds. `snapshot after-public-revoke` and diff.

**Revert:** `GRANT CONNECT ON DATABASE <OTHER_DB> TO PUBLIC;`

## 4. `listen_addresses` and `pg_hba.conf` (14.4)

Today Postgres listens on all interfaces and `ufw` blocks 5432. Narrowing it removes that dependence on the firewall. **Only do this after confirming how the other project connects.**

1. Find out how every client connects. Take several samples over a working day, including the other project's busiest period and any cron jobs:
   ```sql
   select datname, usename, coalesce(client_addr::text, 'socket') as source, application_name, count(*)
   from pg_stat_activity where datname is not null group by 1, 2, 3, 4 order by 1, 2, 3;
   ```
   `socket` is a Unix socket, `127.0.0.1` or `::1` is localhost. Any other address is a remote client. Also read the **host part** of the other project's database setting (host name only, never the password). The command masks credentials:
   ```bash
   grep -hE '^(DATABASE_URL|DATABASE_URI|DB_HOST|PGHOST)=' /path/to/other-project/.env | sed -E 's#(://)[^@/]*@#\1***@#'
   ```
   Ask the other project's owner about remote tools: a database GUI from a laptop, an external backup job, a managed service or a staging environment connecting directly to port 5432.
2. **Stop and leave everything as is if** any client uses a non-loopback address, a public IP or the VPS's own public hostname. Using the VPS's public IP from the VPS itself counts as non-loopback and breaks when `listen_addresses` is `localhost`. Fix that setting in the other project first (agreed with its owner).
3. Back up the configuration (also covers 14.10 revert):
   ```bash
   ts=$(date +%Y%m%d-%H%M%S); cp -a /etc/postgresql/17/main /root/hsb-hardening/pg-conf-$ts
   grep -vE '^\s*(#|$)' /etc/postgresql/17/main/pg_hba.conf        # note every line
   sudo -u postgres psql -X -At -c 'show listen_addresses' -c 'show hba_file' -c 'show config_file'
   ```
4. Change. Add the `hsb` rule first if it is missing, then remove only the world-open lines (`0.0.0.0/0` and `::/0`). Do not edit the other project's lines:
   ```
   host    hsb     hsb     127.0.0.1/32    scram-sha-256
   host    hsb     hsb     ::1/128         scram-sha-256
   ```
   ```bash
   sudo -u postgres psql -X -c "ALTER SYSTEM SET listen_addresses = 'localhost'"
   # edit pg_hba.conf: delete the 0.0.0.0/0 and ::/0 lines
   sudo -u postgres psql -X -c 'select pg_reload_conf()'
   systemctl restart postgresql@17-main
   ```
   Start a stopwatch at the restart and do the section 10 check immediately.

**Verify (14.4):**
```bash
ss -ltn | grep ':5432'                      # only 127.0.0.1:5432 and [::1]:5432
grep -vE '^\s*(#|$)' /etc/postgresql/17/main/pg_hba.conf | grep -E '0\.0\.0\.0/0|::/0'   # no output
nc -vz -w 5 <VPS_IP> 5432                   # on the VPS: refused (public address is no longer bound)
nc -vz -w 5 <VPS_IP> 5432                   # from an outside machine you own: refused or timed out
```
The other project's database stays reachable: its health URL returns the baseline status and `pg_stat_activity` shows its role again within a minute.

**Revert:**
```bash
sudo -u postgres psql -X -c 'ALTER SYSTEM RESET listen_addresses'
cp -a /root/hsb-hardening/pg-conf-<ts>/pg_hba.conf /etc/postgresql/17/main/pg_hba.conf
systemctl restart postgresql@17-main
```

## 5. ufw (14.5)

`ufw` is active and blocks 5432 today. Verify and fill the gaps without a reset.

```bash
ufw status verbose                          # Status: active; Default: deny (incoming), allow (outgoing)
ufw status numbered
```
Required result: default deny incoming, allow incoming only for TCP 22, 80 and 443. If a rule for another port exists, find out which service it serves (`ss -ltnp`) and ask before removing it, since it may belong to the other project. Commands to reach the required state:
```bash
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw delete <rule number>        # only for rules confirmed unused, one at a time
```
Allow 22 before anything that could cut the session. Do not run `ufw reset` or `ufw disable`.

**Verify:** from another machine you own, `nmap -Pn -p- <VPS_IP>` shows only 22, 80 and 443 open (3 open ports). `snapshot after-ufw` and diff.

## 6. SSH hardening (14.6)

1. Check that **nobody logs in as root over SSH or with a password** for deployment or for the other project (CI deploy keys, backup jobs, the other project's owner). Look at `last -a | head -30` and `grep -E 'Accepted (password|publickey) for root' /var/log/auth.log | tail`. If root key logins from CI are in use, stop and arrange another user first. Note that PM2 running as root under systemd is not an SSH login and keeps working.
2. Make sure a sudo user with a key exists: `id <sudo_user>`, `ls -l /home/<sudo_user>/.ssh/authorized_keys`.
3. **Second-session key test.** Keep the current session open. In a new terminal on your computer:
   ```bash
   ssh -o PreferredAuthentications=publickey -o PasswordAuthentication=no <sudo_user>@<VPS_IP> 'sudo -v && echo key-login-and-sudo-ok'
   ```
   Continue only when this prints `key-login-and-sudo-ok`.
4. Back up and write a drop-in whose name sorts before cloud-init's `50-cloud-init.conf` (Ubuntu uses the first value it finds):
   ```bash
   cp -a /etc/ssh /root/hsb-hardening/ssh-$(date +%Y%m%d-%H%M%S)
   printf 'PasswordAuthentication no\nPermitRootLogin no\n' > /etc/ssh/sshd_config.d/00-hsb-hardening.conf
   sshd -t && systemctl reload ssh
   sshd -T | grep -Ei '^(passwordauthentication|permitrootlogin)'     # both "no"
   ```
5. Open a **third** session with the key to confirm login still works, then close the old one.

**Verify (14.6):**
```bash
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no <sudo_user>@<VPS_IP>   # Permission denied
ssh root@<VPS_IP>                                                                          # Permission denied
```

**Revert (from the open root session):** `rm /etc/ssh/sshd_config.d/00-hsb-hardening.conf && systemctl reload ssh`.

## 7. Unattended upgrades and fail2ban (14.7)

```bash
apt-get update && apt-get install -y unattended-upgrades fail2ban
dpkg-reconfigure -plow unattended-upgrades
cat /etc/apt/apt.conf.d/20auto-upgrades       # both APT::Periodic lines set to "1"
```
Leave `Unattended-Upgrade::Automatic-Reboot "false"` (default). Reboots happen in the agreed window (section 8), because a surprise reboot would hit the other project.

`/etc/fail2ban/jail.d/hsb-sshd.local`:
```ini
[DEFAULT]
ignoreip = 127.0.0.1/8 ::1 <YOUR_FIXED_IP_IF_ANY>

[sshd]
enabled  = true
backend  = systemd
bantime  = 600
findtime = 600
maxretry = 5
```
```bash
systemctl enable --now fail2ban && systemctl restart fail2ban
fail2ban-client status sshd
fail2ban-client get sshd bantime findtime maxretry          # 600, 600, 5
systemctl is-enabled unattended-upgrades; systemctl is-active unattended-upgrades
unattended-upgrade --dry-run --debug 2>&1 | tail -5
```
**Verify the ban:** from an outside machine whose IP is not in `ignoreip`, make 5 failed logins in a row (`ssh wronguser@<VPS_IP>` with a wrong key, five times). `fail2ban-client status sshd` then lists that IP under "Banned IP list" and further connections time out. Lift it with `fail2ban-client set sshd unbanip <IP>`. Confirm after more than 600 seconds that the ban expires on its own if you do not unban.

## 8. Maintenance window and reboot (14.8)

Pending reboot and package updates affect both projects.

1. Agree a window in writing with the other project's owner. Record before the reboot: date, start and end time, the contact, and what each side verifies. Keep the record in the private infrastructure repository.
2. Before: `snapshot before-reboot`.
3. `apt-get update && apt-get upgrade -y`, then `reboot`.
4. After the reboot, within 10 minutes verify **both** projects:
   ```bash
   curl -fsS -m 20 https://blog.kartikthakur.dev/api/health
   curl -s -o /dev/null -m 20 -w '%{http_code}\n' <OTHER_URL>
   sudo -iu hsb pm2 list            # hsb-web online (within 120 s of boot)
   pm2 list                         # as root: other project apps online
   snapshot after-reboot; diff /root/hsb-hardening/before-reboot.txt /root/hsb-hardening/after-reboot.txt
   ```
   Restart counts reset after a reboot, so a restart-count difference is expected. Names and status must match.

## 9. nginx edits (14.9)

Every change to `/etc/nginx` follows this order. `ops/nginx/install.sh` does the same for the blog vhost.

```bash
ts=$(date +%Y%m%d-%H%M%S)
cp -a /etc/nginx /etc/nginx.bak-$ts           # 1. timestamped backup before the edit
# 2. edit
if nginx -t; then                              # 3. test before every reload
  systemctl reload nginx
else
  rsync -a --delete /etc/nginx.bak-$ts/ /etc/nginx/     # 4. error: do NOT reload, restore the copy
  nginx -t
fi
```
Never edit the other project's vhost or certificate. After the reload: the other project's vhost and certificate checksums in `snapshot` are unchanged and its HTTP status matches the baseline.

## 10. Postgres restart check (14.10)

After every Postgres restart (section 4) check within 60 seconds that the other project's database accepts a connection from the other project's own role. Run this straight after `systemctl restart postgresql@17-main`:

```bash
start=$(date +%s)
until sudo -u postgres psql -X -At -c "select 1" >/dev/null 2>&1; do sleep 1; done
# connect as the other project's role, with its credentials from its own env file (not printed):
#   PGPASSWORD=... psql -h 127.0.0.1 -U <OTHER_ROLE> -d <OTHER_DB> -c 'select 1'
# or use the other project's health URL if it reads the database:
curl -fsS -m 20 <OTHER_HEALTH_URL> && echo "other project ok after $(( $(date +%s) - start )) s"
```
If it is not working within 60 seconds, revert the most recent Postgres configuration change (section 4 revert), restart again and re-check.

## 11. Per-user Node for `hsb` (14.12)

Follow `ops/runbooks/node-on-vps.md`. Before: `snapshot before-node`. After: `snapshot after-node`, then:

```bash
diff <(sed -n '/== node (root)/,/== pm2 services/p' /root/hsb-hardening/before-node.txt) \
     <(sed -n '/== node (root)/,/== pm2 services/p' /root/hsb-hardening/after-node.txt)
```
The diff must show no difference in the other project's Node path and version and in its PM2 apps (names, status, restart counts). If any differs, stop and undo the Node change for `hsb` (`sudo -iu hsb bash -lc 'nvm uninstall <version>'`).

## Done criteria

| Criterion | Evidence to record |
|---|---|
| 14.1 PM2 as `hsb` | `ps` output, `pm2 list` after reboot, boot-to-online time |
| 14.2 role and database | `\du hsb`, `\l hsb`, `rolconnlimit`, `rolconfig` |
| 14.3 PUBLIC revoke | rejected connection as `hsb`, other project still connects |
| 14.4 listen and hba | `ss -ltn`, external refusal, other project reachable |
| 14.5 ufw | `ufw status verbose`, external scan with 3 open ports |
| 14.6 SSH | `sshd -T` lines, rejected root and password logins |
| 14.7 updates and fail2ban | `fail2ban-client get`, a test ban |
| 14.8 maintenance window | the written record, both projects verified within 10 minutes |
| 14.9 nginx | backup path, `nginx -t` output |
| 14.10 restart check | seconds until the other project's database answers |
| 14.12 Node | before and after diff, `node -v` for `hsb` |

Report each result to the owner (task 15.17).
