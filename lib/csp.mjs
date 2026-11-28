/**
 * Production Content-Security-Policy (design section 9, `hsb-security-headers.conf`; D-4; Requirement 13.11).
 *
 * Plain JavaScript on purpose: `next.config.mjs` runs before any TypeScript compilation and cannot
 * import `.ts` files. `lib/csp.ts` re-exports these functions with types for application code.
 * This file is the single source of the policy string. Keep the nginx snippet in step with it.
 */

/**
 * Returns the origin of `MEDIA_BASE_URL` when it is an absolute http(s) URL on another origin,
 * otherwise an empty string (media served from the site origin is already covered by `'self'`).
 *
 * @param {string | undefined} mediaBaseUrl
 * @returns {string}
 */
export function mediaHostFromBaseUrl(mediaBaseUrl) {
  if (typeof mediaBaseUrl !== 'string' || mediaBaseUrl.trim() === '') return ''
  try {
    const url = new URL(mediaBaseUrl)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return ''
    return url.origin
  } catch {
    return ''
  }
}

/**
 * Builds the production CSP. `mediaHost` replaces the `<MEDIA_HOST>` placeholder of the design;
 * when empty, the entry is omitted.
 *
 * @param {{ mediaHost?: string }} [options]
 * @returns {string}
 */
export function buildCsp(options = {}) {
  const mediaHost = typeof options.mediaHost === 'string' ? options.mediaHost.trim() : ''
  const directives = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com",
    "style-src 'self' 'unsafe-inline'",
    [
      "img-src 'self' data:",
      mediaHost,
      'https://www.google-analytics.com https://www.googletagmanager.com',
    ]
      .filter((part) => part !== '')
      .join(' '),
    "font-src 'self'",
    "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com",
    // 'self': the Admin_Panel embeds /live-preview/<id> in an iframe on the same origin.
    "frame-src 'self' https://www.youtube-nocookie.com",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'self'",
    "form-action 'self'",
  ]
  return directives.join('; ')
}
