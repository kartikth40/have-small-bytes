import { config } from '@/lib/config'

/**
 * Absolute URL helpers. The host comes from configuration (`config.siteUrl`), never from source.
 * Both functions accept an optional `base` so they can be called without the environment.
 */

/** Resolves a path (or an already absolute URL) against the site URL. */
export function absoluteUrl(path: string, base: string = config.siteUrl): string {
  return new URL(path, base).toString()
}

/** Absolute canonical URL for a path: no query string and no fragment. */
export function canonicalFor(path: string, base: string = config.siteUrl): string {
  const url = new URL(path, base)
  url.search = ''
  url.hash = ''
  return url.toString()
}
