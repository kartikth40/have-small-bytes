import config from '@payload-config'
import { NextResponse } from 'next/server'
import { getPayload } from 'payload'

import { log } from '@/lib/log'

export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }
const TIMEOUT_MS = 3000

/**
 * Liveness plus database reachability (Requirement 15.8, 15.12).
 * Runs `select 1` on the Payload adapter's own pool, so it opens no extra connection.
 * 200 when the query answers within 3 s, otherwise 503. No details are returned.
 */
export async function GET(): Promise<Response> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), TIMEOUT_MS)
  })

  const check = (async (): Promise<boolean> => {
    const payload = await getPayload({ config })
    await payload.db.pool.query('select 1')
    return true
  })().catch((error: unknown) => {
    log.error('health', 'database check failed', error)
    return false
  })

  const ok = await Promise.race([check, timeout])
  if (timer) clearTimeout(timer)
  if (!ok) log.warn('health', 'unhealthy', { timeout_ms: TIMEOUT_MS })

  return NextResponse.json(
    { status: ok ? 'ok' : 'unavailable' },
    { status: ok ? 200 : 503, headers: NO_STORE },
  )
}
