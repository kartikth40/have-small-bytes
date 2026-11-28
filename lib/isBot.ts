/**
 * Bot filter for the counters (Requirement 12.7).
 * An empty or missing user agent is not a bot. Matching is a case-insensitive substring test.
 */

/** Used when `BOT_UA_PATTERNS` is not set. */
export const DEFAULT_BOT_PATTERNS: readonly string[] = [
  'bot',
  'crawler',
  'spider',
  'slurp',
  'headlesschrome',
  'lighthouse',
  'facebookexternalhit',
  'curl/',
  'wget/',
  'python-requests',
  'go-http-client',
  'java/',
  'libwww-perl',
  'okhttp',
]

export function isBot(userAgent: string | null | undefined, patterns: readonly string[]): boolean {
  if (userAgent === null || userAgent === undefined) return false
  const ua = userAgent.trim().toLowerCase()
  if (ua === '') return false
  return patterns.some((pattern) => {
    const p = pattern.trim().toLowerCase()
    return p !== '' && ua.includes(p)
  })
}
