'use strict'
/**
 * PM2 app definition for the Have Small Bytes site (Requirement 15.1, 15.2, 13.4).
 * Install at /opt/hsb/shared/ecosystem.config.cjs (deploy.sh copies it from the Release) and
 * start once with: pm2 start /opt/hsb/shared/ecosystem.config.cjs && pm2 save
 *
 * Secrets are not listed here. load-env.cjs reads /opt/hsb/shared/.env before server.js starts.
 * Fixed values below win over the env file, so the listen address cannot be changed by it.
 * Reload with `pm2 reload hsb-web --update-env`; in fork mode this restarts the process.
 */
module.exports = {
  apps: [
    {
      name: 'hsb-web',
      cwd: '/opt/hsb/current',
      script: 'server.js',
      node_args: '-r /opt/hsb/current/ops/pm2/load-env.cjs',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      // Lean limits for a shared 3.8 GB VPS. A blog this size usually runs at 200-350 MB RSS.
      // If `pm2 list` shows restarts climbing, raise both values (for example 512 / 700M).
      max_memory_restart: '600M',
      env: {
        NODE_ENV: 'production',
        HOSTNAME: '127.0.0.1',
        PORT: '3001',
        NODE_OPTIONS: '--max-old-space-size=384',
      },
      out_file: '/opt/hsb/shared/logs/hsb-web.out.log',
      error_file: '/opt/hsb/shared/logs/hsb-web.err.log',
      time: true,
    },
  ],
}
