/**
 * Server-side syntax highlighting (design section 4, Requirements 3.7 and 3.8).
 *
 * Shiki core with the JavaScript regex engine (no WASM), a fixed language list and two themes
 * emitted as CSS variables (`--shiki-light`, `--shiki-dark`), so the theme switch is CSS only.
 * Import this module from server code only. No client module may import it.
 *
 * `highlight()` never throws. An unsupported language or any Shiki error yields escaped
 * `<pre><code>` with every character of the code preserved.
 */
import 'server-only'

import { createHash } from 'node:crypto'
import { createHighlighterCore, type HighlighterCore, type ShikiTransformer } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'

export const SUPPORTED_LANGUAGES = [
  'js',
  'jsx',
  'ts',
  'tsx',
  'json',
  'yaml',
  'bash',
  'shell',
  'sql',
  'java',
  'kotlin',
  'python',
  'go',
  'rust',
  'c',
  'cpp',
  'csharp',
  'html',
  'css',
  'xml',
  'markdown',
  'diff',
  'text',
] as const

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number]

const LIGHT_THEME = 'github-light'
const DARK_THEME = 'github-dark'
const CACHE_LIMIT = 200

/** Maps each supported language to the Shiki grammar it loads. `text` needs no grammar. */
const GRAMMARS = {
  javascript: () => import('shiki/langs/javascript.mjs'),
  jsx: () => import('shiki/langs/jsx.mjs'),
  typescript: () => import('shiki/langs/typescript.mjs'),
  tsx: () => import('shiki/langs/tsx.mjs'),
  json: () => import('shiki/langs/json.mjs'),
  yaml: () => import('shiki/langs/yaml.mjs'),
  shellscript: () => import('shiki/langs/shellscript.mjs'),
  sql: () => import('shiki/langs/sql.mjs'),
  java: () => import('shiki/langs/java.mjs'),
  kotlin: () => import('shiki/langs/kotlin.mjs'),
  python: () => import('shiki/langs/python.mjs'),
  go: () => import('shiki/langs/go.mjs'),
  rust: () => import('shiki/langs/rust.mjs'),
  c: () => import('shiki/langs/c.mjs'),
  cpp: () => import('shiki/langs/cpp.mjs'),
  csharp: () => import('shiki/langs/csharp.mjs'),
  html: () => import('shiki/langs/html.mjs'),
  css: () => import('shiki/langs/css.mjs'),
  xml: () => import('shiki/langs/xml.mjs'),
  markdown: () => import('shiki/langs/markdown.mjs'),
  diff: () => import('shiki/langs/diff.mjs'),
}

const LANGUAGE_TO_GRAMMAR: Record<SupportedLanguage, string> = {
  js: 'javascript',
  jsx: 'jsx',
  ts: 'typescript',
  tsx: 'tsx',
  json: 'json',
  yaml: 'yaml',
  bash: 'shellscript',
  shell: 'shellscript',
  sql: 'sql',
  java: 'java',
  kotlin: 'kotlin',
  python: 'python',
  go: 'go',
  rust: 'rust',
  c: 'c',
  cpp: 'cpp',
  csharp: 'csharp',
  html: 'html',
  css: 'css',
  xml: 'xml',
  markdown: 'markdown',
  diff: 'diff',
  text: 'text',
}

export type HighlightResult = { html: string }

let highlighterPromise: Promise<HighlighterCore> | null = null

function getHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighterCore({
      themes: [import('shiki/themes/github-light.mjs'), import('shiki/themes/github-dark.mjs')],
      langs: Object.values(GRAMMARS).map((load) => load()),
      engine: createJavaScriptRegexEngine(),
    }).catch((err: unknown) => {
      // Allow a later call to retry instead of caching a failed start.
      highlighterPromise = null
      throw err
    })
  }
  return highlighterPromise
}

/** Creates the highlighter once, at server start. Never throws. */
export async function preloadHighlighter(): Promise<void> {
  try {
    await getHighlighter()
  } catch (err) {
    console.error('[highlight] preload failed:', err instanceof Error ? err.message : 'unknown error')
  }
}

export function isSupportedLanguage(language: string): language is SupportedLanguage {
  return Object.prototype.hasOwnProperty.call(LANGUAGE_TO_GRAMMAR, language)
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function fallbackHtml(code: string): string {
  return `<pre class="shiki shiki-fallback" tabindex="0"><code>${escapeHtml(code)}</code></pre>`
}

function lineTransformer(lines: ReadonlySet<number>): ShikiTransformer {
  return {
    name: 'hsb-highlight-lines',
    line(node, line) {
      if (lines.has(line)) node.properties['data-highlighted'] = 'true'
    },
  }
}

// Small in-process LRU. A Map keeps insertion order, so the first key is the least recent.
const cache = new Map<string, string>()

function cacheKey(language: string, code: string, lines: readonly number[]): string {
  return createHash('sha256').update(`${language}\0${lines.join(',')}\0${code}`).digest('hex')
}

function cacheGet(key: string): string | undefined {
  const hit = cache.get(key)
  if (hit === undefined) return undefined
  cache.delete(key)
  cache.set(key, hit)
  return hit
}

function cacheSet(key: string, html: string): void {
  cache.set(key, html)
  if (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next()
    if (!oldest.done) cache.delete(oldest.value)
  }
}

/**
 * Highlights `code`. `highlightLines` are 1-based line numbers; each gets `data-highlighted`
 * on its `.line` span. The result is trusted HTML: Shiki escapes all code text.
 */
export async function highlight(
  code: string,
  language: string,
  highlightLines: readonly number[] = [],
): Promise<HighlightResult> {
  try {
    const lang = String(language ?? '').toLowerCase()
    if (!isSupportedLanguage(lang)) return { html: fallbackHtml(code) }

    const lines = [...new Set(highlightLines.filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b)
    const key = cacheKey(lang, code, lines)
    const cached = cacheGet(key)
    if (cached !== undefined) return { html: cached }

    const highlighter = await getHighlighter()
    const html = highlighter.codeToHtml(code, {
      lang: LANGUAGE_TO_GRAMMAR[lang],
      themes: { light: LIGHT_THEME, dark: DARK_THEME },
      defaultColor: false,
      transformers: lines.length > 0 ? [lineTransformer(new Set(lines))] : [],
    })
    cacheSet(key, html)
    return { html }
  } catch (err) {
    console.error('[highlight] fallback used:', err instanceof Error ? err.message : 'unknown error')
    return { html: fallbackHtml(typeof code === 'string' ? code : '') }
  }
}
