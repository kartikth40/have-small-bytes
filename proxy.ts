/**
 * Next.js 16 proxy (formerly middleware). Answers old URLs with a real 301 from the redirects
 * map (Requirements 9.1 to 9.3, decision D-12). Everything else passes through, so unknown paths
 * reach `not-found.tsx` and answer 404. Never redirects to the home page.
 *
 * Runtime: Node.js (the Next.js 16 default for proxy; the `runtime` option is not allowed here).
 * Spike R-5 in docs/spikes.md records the owner's check of this lookup.
 */
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

import { getRedirectMap, lookupRedirect } from '@/lib/cal/redirects'

export async function proxy(request: NextRequest) {
  let target: string | null
  try {
    target = lookupRedirect(await getRedirectMap(), request.nextUrl.pathname)
  } catch (err) {
    // A lookup failure must not take the site down: serve the page normally.
    console.error('[proxy] redirect lookup failed', err instanceof Error ? err.message : 'unknown error')
    return NextResponse.next()
  }
  if (target === null) return NextResponse.next()

  const destination = new URL(target, process.env.SITE_URL || request.url)
  if (destination.search === '' && request.nextUrl.search !== '') destination.search = request.nextUrl.search
  return NextResponse.redirect(destination, 301)
}

export const config = {
  // Skip the Payload admin and API, Next.js internals, media files and any path with a file extension.
  matcher: ['/((?!api/|admin|_next/|media/|.*\\..*).*)'],
}
