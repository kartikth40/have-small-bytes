/**
 * Link sanitiser (Requirement 13.12). Pure, no dependencies.
 *
 * Allows `http:`, `https:`, `mailto:` and relative paths (including `#fragment`, `?query`, `/path`).
 * Any other scheme (`javascript:`, `data:`, `vbscript:`, `file:` and so on) returns `'#'`.
 * Mixed case, whitespace and control characters inside the scheme (`JaVa\tScRiPt:`) are ignored
 * before the check, because browsers strip them when resolving a URL.
 */

const ALLOWED_SCHEMES = new Set(['http', 'https', 'mailto'])

// ASCII control and space (U+0000-U+0020), DEL and C1 controls (U+007F-U+009F),
// Unicode whitespace separators, zero-width and BOM characters.
const IGNORED_CHARS = /[\u0000-\u0020\u007f-\u009f\u00a0\u1680\u180e\u2000-\u200f\u2028\u2029\u202f\u205f\u2060\u3000\ufeff]/g

const SCHEME = /^([a-z][a-z0-9+.-]*):/i

export function safeHref(url: unknown): string {
  if (typeof url !== 'string') return '#'

  const trimmed = url.trim()
  if (trimmed === '') return '#'

  const compact = trimmed.replace(IGNORED_CHARS, '')
  const match = SCHEME.exec(compact)
  if (match) {
    return ALLOWED_SCHEMES.has(match[1].toLowerCase()) ? trimmed : '#'
  }

  // A scheme-like prefix that only appears once ignored characters are removed is treated as unsafe
  // only when it matched above; everything else is a relative reference.
  return trimmed
}
