/**
 * Single wrapper around the Next.js caching primitive (spike R-2: `unstable_cache`).
 * Swapping to `'use cache'` + `cacheTag` later is a change to this file only.
 *
 * `unstable_cache` serialises results to JSON, so `fn` must return plain data
 * (DTOs carry ISO strings, never Date objects).
 *
 * Server-only module. Do not import this file from client components.
 */
import 'server-only'

// `.js` extension kept consistent with lib/cal/revalidate.ts (Node ESM resolution under the Payload CLI).
import { unstable_cache } from 'next/cache.js'

export function cached<A extends unknown[], R>(
  key: string | string[],
  tags: string[],
  fn: (...args: A) => Promise<R>,
  revalidateSeconds: number | false,
): (...args: A) => Promise<R> {
  const keyParts = Array.isArray(key) ? key : [key]
  // unstable_cache is typed on `(...args: any[])`; the casts keep the caller's exact signature.
  const wrapped = unstable_cache(fn as unknown as (...args: unknown[]) => Promise<R>, keyParts, {
    revalidate: revalidateSeconds,
    tags,
  })
  return wrapped as unknown as (...args: A) => Promise<R>
}
