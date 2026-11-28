// No 'server-only' import: loaded by the Payload CLI (plain Node ESM).
import { createHmac, timingSafeEqual } from 'node:crypto'

// Relative import: this module is loaded by payload.config.ts, which the Payload CLI also loads.
import { config } from '../config'

/**
 * True when the `x-cron-secret` header exactly equals the configured CRON_SECRET.
 * Both values are hashed to equal length before `timingSafeEqual`, so the comparison
 * is constant-time and leaks no length information.
 */
export function isCronAuthorised(headers: Headers): boolean {
  const expected = config.cronSecret
  const given = headers.get('x-cron-secret')
  if (!expected || given === null) return false
  const key = 'hsb-cron-compare'
  const a = createHmac('sha256', key).update(given).digest()
  const b = createHmac('sha256', key).update(expected).digest()
  return timingSafeEqual(a, b)
}
