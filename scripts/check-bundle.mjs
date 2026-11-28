// Owner-run bundle check (task 11.37). Run after `npm run build`:
//   node scripts/check-bundle.mjs
// Fails (exit 1) if Shiki or syntax-highlighter code, or the string `img.icons8.com`,
// appears anywhere under .next/static.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const staticDir = path.join(root, '.next', 'static')

const markers = [
  { label: 'img.icons8.com', re: /img\.icons8\.com/ },
  { label: 'shiki', re: /\bshiki\b|node_modules\/shiki|@shikijs\//i },
  { label: 'oniguruma (Shiki engine)', re: /oniguruma/i },
  { label: 'react-syntax-highlighter', re: /react-syntax-highlighter/ },
  { label: 'highlight.js', re: /highlight\.js|\bhljs\b/ },
  { label: 'prismjs', re: /prismjs|refractor/ },
]

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) walk(full, out)
    else if (/\.(js|mjs|cjs|css|html|json|map|txt)$/.test(name)) out.push(full)
  }
}

if (!existsSync(staticDir)) {
  console.error('.next/static not found. Run `npm run build` first.')
  process.exit(1)
}

const files = []
walk(staticDir, files)

const hits = new Map()
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  for (const { label, re } of markers) {
    if (re.test(text)) {
      const r = path.relative(root, file).split(path.sep).join('/')
      if (!hits.has(r)) hits.set(r, [])
      hits.get(r).push(label)
    }
  }
}

if (hits.size > 0) {
  console.error(`Bundle check failed: ${hits.size} file(s) contain forbidden markers:`)
  for (const [file, labels] of hits) console.error(`  ${file}: ${labels.join(', ')}`)
  process.exit(1)
}

console.log(`Bundle check passed (${files.length} files scanned in .next/static).`)
