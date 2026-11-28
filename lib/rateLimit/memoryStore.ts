import type { HitResult, Store } from './window'

const SWEEP_INTERVAL_MS = 60_000
const MAX_ENTRIES = 50_000

/**
 * In-process counter store for the high-volume, low-stakes policies (views, shares).
 * Expired buckets are swept lazily on `hit` (no timers, so nothing keeps the process alive).
 */
export function createMemoryStore(): Store & { size(): number } {
  const buckets = new Map<string, { count: number; expiresAtMs: number }>()
  let nextSweepMs = 0

  function sweep(nowMs: number): void {
    nextSweepMs = nowMs + SWEEP_INTERVAL_MS
    for (const [key, bucket] of buckets) {
      if (bucket.expiresAtMs <= nowMs) buckets.delete(key)
    }
  }

  return {
    async hit(key, windowSeconds, nowMs): Promise<HitResult> {
      if (nowMs >= nextSweepMs || buckets.size > MAX_ENTRIES) sweep(nowMs)
      const windowMs = windowSeconds * 1000
      const windowEndsAtMs = (Math.floor(nowMs / windowMs) + 1) * windowMs
      const existing = buckets.get(key)
      if (existing && existing.expiresAtMs > nowMs) {
        existing.count += 1
        return { count: existing.count, windowEndsAtMs: existing.expiresAtMs }
      }
      buckets.set(key, { count: 1, expiresAtMs: windowEndsAtMs })
      return { count: 1, windowEndsAtMs }
    },
    size: () => buckets.size,
  }
}
