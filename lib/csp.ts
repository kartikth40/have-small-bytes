/**
 * Typed entry point for the production Content-Security-Policy (design section 9, D-4, Requirement 13.11).
 * The implementation lives in `lib/csp.mjs` so that `next.config.mjs` can import it without TypeScript.
 */
import { buildCsp as buildCspImpl, mediaHostFromBaseUrl as mediaHostImpl } from './csp.mjs'

export type CspOptions = {
  /** Origin of the Media_Host when it differs from the site origin, e.g. `https://media.example.com`. */
  mediaHost?: string
}

/** The production CSP header value. */
export const buildCsp = (options: CspOptions = {}): string => buildCspImpl(options)

/** Origin of `MEDIA_BASE_URL` when absolute http(s), otherwise `''`. */
export const mediaHostFromBaseUrl = (mediaBaseUrl: string | undefined): string => mediaHostImpl(mediaBaseUrl)
