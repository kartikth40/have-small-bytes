// Client import guard (task 13.30; design, Security, requirement 11.2).
// Fails when a file whose first statement is a 'use client' directive imports a server-only module.
// Also fails when a file under server/ or lib/cal/ lacks `import 'server-only'`, unless it carries the
// exemption comment for files loaded by the Payload CLI (plain Node ESM, where the import would throw).
// Run: node scripts/check-client-imports.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const scanDirs = ['app', 'components', 'lib', 'server']
const exts = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts'])
const skipDirs = new Set(['node_modules', '.next'])

const bannedPackages = ['payload', '@payload-config', 'drizzle-orm', 'pg']

function walk(dir, out) {
  let entries
  try {
    entries = readdirSync(dir)
  } catch {
    return
  }
  for (const name of entries) {
    if (skipDirs.has(name)) continue
    const full = path.join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) walk(full, out)
    else if (exts.has(path.extname(name))) out.push(full)
  }
}

// Remove leading whitespace and comments, return the remaining source start.
function stripLeading(src) {
  let s = src.replace(/^\uFEFF/, '')
  for (;;) {
    const before = s
    s = s.replace(/^\s+/, '')
    if (s.startsWith('//')) {
      const i = s.indexOf('\n')
      s = i === -1 ? '' : s.slice(i + 1)
    } else if (s.startsWith('/*')) {
      const i = s.indexOf('*/')
      s = i === -1 ? '' : s.slice(i + 2)
    }
    if (s === before) return s
  }
}

function hasUseClient(src) {
  return /^(['"])use client\1\s*;?/.test(stripLeading(src))
}

function hasServerOnly(src) {
  return /^\s*import\s+(['"])server-only\1/m.test(src)
}

const CLI_EXEMPT_COMMENT = "// No 'server-only' import: loaded by the Payload CLI (plain Node ESM)."

function hasCliExemption(src) {
  return src.split(/\r?\n/).some((line) => line.trim() === CLI_EXEMPT_COMMENT)
}

function specifiers(src) {
  const found = []
  const patterns = [
    /\bimport\s+(?:type\s+)?(?:[\w*${}\s,]+?\s+from\s+)?(['"])([^'"]+)\1/g,
    /\bexport\s+(?:type\s+)?(?:\*|\{[^}]*\})\s+from\s+(['"])([^'"]+)\1/g,
    /\bimport\s*\(\s*(['"])([^'"]+)\1\s*\)/g,
    /\brequire\s*\(\s*(['"])([^'"]+)\1\s*\)/g,
  ]
  for (const re of patterns) {
    let m
    while ((m = re.exec(src))) found.push(m[2])
  }
  return found
}

function isInside(abs, relDir) {
  const target = path.join(root, relDir) + path.sep
  return (abs + path.sep).startsWith(target) || abs === path.join(root, relDir)
}

function violation(spec, file) {
  for (const pkg of bannedPackages) {
    if (spec === pkg || spec.startsWith(`${pkg}/`)) return `banned package "${pkg}"`
  }
  if (spec === '@/server' || spec.startsWith('@/server/')) return 'imports @/server/*'
  if (spec === '@/lib/cal' || spec.startsWith('@/lib/cal/')) return 'imports @/lib/cal'
  if (spec.startsWith('.')) {
    const abs = path.resolve(path.dirname(file), spec)
    if (isInside(abs, 'server')) return 'relative import into server/'
    if (isInside(abs, path.join('lib', 'cal'))) return 'relative import into lib/cal/'
  }
  return null
}

const files = []
for (const d of scanDirs) walk(path.join(root, d), files)

const rel = (f) => path.relative(root, f).split(path.sep).join('/')
const violations = []
const missingGuard = []

for (const file of files) {
  const src = readFileSync(file, 'utf8')
  const r = rel(file)
  if (hasUseClient(src)) {
    for (const spec of specifiers(src)) {
      const why = violation(spec, file)
      if (why) violations.push(`${r}: import "${spec}" (${why})`)
    }
  }
  if ((r.startsWith('server/') || r.startsWith('lib/cal/')) && !hasServerOnly(src) && !hasCliExemption(src)) {
    missingGuard.push(r)
  }
}

if (missingGuard.length > 0) {
  console.error(
    `Client import guard failed: ${missingGuard.length} file(s) under server/ and lib/cal/ lack import 'server-only' ` +
      `(or the CLI exemption comment):`,
  )
  for (const m of missingGuard) console.error(`  ${m}`)
}

if (violations.length > 0) {
  console.error(`Client import guard failed: ${violations.length} violation(s):`)
  for (const v of violations) console.error(`  ${v}`)
}

if (violations.length > 0 || missingGuard.length > 0) process.exit(1)

console.log(`Client import guard passed (${files.length} files scanned).`)
