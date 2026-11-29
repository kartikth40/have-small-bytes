/**
 * Redirect lookup for `proxy.ts` (Requirements 9.1, 9.2, 9.3, decision D-12, spike R-5).
 *
 * Design choice for R-5: Next.js 16 `proxy.ts` runs on the Node.js runtime (the `runtime` option is
 * not available there), so it can use the Payload Local API directly. The map is held in a module
 * variable and refreshed at most every 60 s. `unstable_cache` is deliberately NOT used here because
 * it depends on the request/render cache context, which a proxy invocation may not have. A
 * `revalidateTag('redirects')` from the Redirects hook therefore does not reset this map. A new
 * redirect is served within 60 s, which satisfies the 60 s rule of Requirements 4.17 and 9.2.
 *
 * Payload and the config are imported dynamically, so loading this module in the proxy bundle is
 * cheap and the Payload instance starts only on the first lookup.
 *
 * Server-only module.
 */
import 'server-only'

import { log } from '../log'

export const REDIRECT_REFRESH_MS = 60_000
const MAX_HOPS = 5

type RedirectRow = { from?: unknown; to?: unknown }

type Snapshot = { map: Record<string, string>; fetchedAt: number }

let snapshot: Snapshot | null = null
let inflight: Promise<Snapshot> | null = null

function siteOrigin(): string | null {
  try {
    return new URL(process.env.SITE_URL || 'http://localhost:3000').origin
  } catch {
    return null
  }
}

/** Site path (with query) for a `to` value: a path, or an absolute URL on this site. Otherwise null. */
function toSitePath(value: string, origin: string | null): string | null {
  if (value.startsWith('//')) return null
  if (value.startsWith('/')) return value
  try {
    const url = new URL(value)
    return url.origin === origin ? `${url.pathname}${url.search}` : null
  } catch {
    return null
  }
}

/** Strips a trailing slash (except for `/`). Query and fragment are not part of a pathname. */
export function normalisePath(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith('/') ? pathname.replace(/\/+$/, '') || '/' : pathname
}

/**
 * Pure. Builds the lookup map from stored rows. Targets outside this site are dropped (no open
 * redirect), and chains are flattened so a request needs one 301 hop. Loops and chains longer than
 * 5 hops are dropped.
 */
export function buildRedirectMap(rows: readonly RedirectRow[], origin: string | null): Record<string, string> {
  const direct = new Map<string, string>()
  for (const row of rows) {
    if (typeof row.from !== 'string' || typeof row.to !== 'string') continue
    if (!row.from.startsWith('/') || row.from.startsWith('//')) continue
    const to = toSitePath(row.to, origin)
    if (to !== null) direct.set(normalisePath(row.from), to)
  }

  const flat: Record<string, string> = {}
  for (const [from, first] of direct) {
    let target = first
    let hops = 1
    let ok = true
    while (direct.has(normalisePath(target.split('?')[0] as string))) {
      if (hops >= MAX_HOPS) {
        ok = false
        break
      }
      target = direct.get(normalisePath(target.split('?')[0] as string)) as string
      hops += 1
    }
    if (ok && normalisePath(target.split('?')[0] as string) !== from) flat[from] = target
  }
  return flat
}

/** Pure. Target for a request pathname, or null when there is no redirect. Own-prototype keys only. */
export function lookupRedirect(map: Readonly<Record<string, string>>, pathname: string): string | null {
  const key = normalisePath(pathname)
  return Object.prototype.hasOwnProperty.call(map, key) ? (map[key] as string) : null
}

async function fetchSnapshot(): Promise<Snapshot> {
  const [{ default: config }, { getPayload }] = await Promise.all([import('@payload-config'), import('payload')])
  const payload = await getPayload({ config })
  // The redirects collection has public read access, so this stays at overrideAccess: false.
  const result = await payload.find({
    collection: 'redirects',
    limit: 0,
    pagination: false,
    depth: 0,
    select: { from: true, to: true },
    overrideAccess: false,
  })
  return {
    map: buildRedirectMap(result.docs as unknown as RedirectRow[], siteOrigin()),
    fetchedAt: Date.now(),
  }
}

/**
 * Map of old path to new path, refreshed every 60 s. If a refresh fails and an older map exists,
 * the older map is returned. If there is no map yet, the error is thrown.
 */
export async function getRedirectMap(): Promise<Record<string, string>> {
  if (snapshot && Date.now() - snapshot.fetchedAt < REDIRECT_REFRESH_MS) return snapshot.map
  if (!inflight) {
    inflight = fetchSnapshot()
      .then((fresh) => {
        snapshot = fresh
        return fresh
      })
      .finally(() => {
        inflight = null
      })
  }
  try {
    return (await inflight).map
  } catch (err) {
    log.error('redirects', snapshot ? 'refresh failed, serving the previous list' : 'load failed', err)
    if (snapshot) return snapshot.map
    throw err
  }
}
