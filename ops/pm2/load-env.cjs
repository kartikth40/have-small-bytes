'use strict'
/**
 * Preload for the PM2 app: node -r ./load-env.cjs server.js
 * Reads KEY=VALUE lines from the shared env file into process.env. Values already present
 * in the environment win. Nothing is printed. Used with `node_args` in ecosystem.config.cjs.
 */
const fs = require('node:fs')

const file = process.env.HSB_ENV_FILE || '/opt/hsb/shared/.env'

function parse(text) {
  const out = {}
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (line === '' || line.startsWith('#')) continue
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line)
    if (!m) continue
    let value = m[2]
    const quote = value[0]
    if ((quote === '"' || quote === "'") && value.endsWith(quote) && value.length >= 2) {
      value = value.slice(1, -1)
      if (quote === '"') value = value.replace(/\\n/g, '\n').replace(/\\"/g, '"')
    } else {
      value = value.replace(/\s+#.*$/, '')
    }
    out[m[1]] = value
  }
  return out
}

let text
try {
  text = fs.readFileSync(file, 'utf8')
} catch (err) {
  // Name the file and the error code only, never contents.
  process.stderr.write(`load-env: cannot read ${file} (${err && err.code ? err.code : 'error'})\n`)
  process.exit(1)
}

for (const [key, value] of Object.entries(parse(text))) {
  if (process.env[key] === undefined) process.env[key] = value
}

module.exports = { parse }
