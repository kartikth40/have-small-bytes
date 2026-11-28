'use strict'
/**
 * Runs a command with PGHOST, PGPORT, PGUSER, PGPASSWORD and PGDATABASE derived from
 * DATABASE_URI in the shared env file, so the password never appears in a process argument list.
 * Prints nothing itself and never echoes the URI.
 *
 * Usage: node with-pg-env.cjs <command> [args...]
 *   HSB_ENV_FILE overrides /opt/hsb/shared/.env.
 */
const fs = require('node:fs')
const { spawnSync } = require('node:child_process')

const file = process.env.HSB_ENV_FILE || '/opt/hsb/shared/.env'
const [command, ...args] = process.argv.slice(2)
if (!command) {
  process.stderr.write('with-pg-env: no command given\n')
  process.exit(2)
}

let uri = process.env.DATABASE_URI
if (!uri) {
  let text
  try {
    text = fs.readFileSync(file, 'utf8')
  } catch (err) {
    process.stderr.write(`with-pg-env: cannot read ${file} (${err && err.code ? err.code : 'error'})\n`)
    process.exit(2)
  }
  for (const raw of text.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?DATABASE_URI\s*=\s*(.*)$/.exec(raw)
    if (m) {
      uri = m[1].trim().replace(/^(["'])(.*)\1$/, '$2')
    }
  }
}
if (!uri) {
  process.stderr.write('with-pg-env: DATABASE_URI is not set\n')
  process.exit(2)
}

let url
try {
  url = new URL(uri)
} catch {
  process.stderr.write('with-pg-env: DATABASE_URI is not a valid URL\n')
  process.exit(2)
}

const env = { ...process.env }
if (url.hostname) env.PGHOST = decodeURIComponent(url.hostname)
if (url.port) env.PGPORT = url.port
if (url.username) env.PGUSER = decodeURIComponent(url.username)
if (url.password) env.PGPASSWORD = decodeURIComponent(url.password)
const db = decodeURIComponent(url.pathname.replace(/^\//, ''))
if (db) env.PGDATABASE = db

const result = spawnSync(command, args, { env, stdio: 'inherit' })
if (result.error) {
  process.stderr.write(`with-pg-env: cannot run ${command} (${result.error.code || 'error'})\n`)
  process.exit(127)
}
process.exit(result.status === null ? 1 : result.status)
