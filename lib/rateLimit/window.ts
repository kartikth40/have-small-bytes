/**
 * Fixed-window rate limiting core (design section 8, Rate_Limiter). Pure apart from the
 * injected `Store`, so it can be tested with an in-memory fake.
 */

export type Policy = { name: string; limit: number; windowSeconds: number }

export type HitResult = { count: number; windowEndsAtMs: number }

export interface Store {
  /**
   * Increments the counter for `key` (which already contains the window start) and returns the
   * new count. `windowSeconds` and `nowMs` let the store compute the expiry of the bucket.
   */
  hit(key: string, windowSeconds: number, nowMs: number): Promise<HitResult>
}

export type CheckResult = { ok: true } | { ok: false; retryAfterSeconds: number }

/** Start of the fixed window that contains `nowMs`. */
export function windowStartMs(nowMs: number, windowSeconds: number): number {
  const windowMs = windowSeconds * 1000
  return Math.floor(nowMs / windowMs) * windowMs
}

/** Seconds until the window resets, rounded up and clamped to 1..windowSeconds (12.2). */
export function retryAfterSeconds(nowMs: number, windowSeconds: number): number {
  const windowMs = windowSeconds * 1000
  const remainingMs = windowStartMs(nowMs, windowSeconds) + windowMs - nowMs
  return Math.min(Math.max(Math.ceil(remainingMs / 1000), 1), windowSeconds)
}

/** Bucket key: `policy:subject:windowStart`. */
export function bucketKey(policy: Policy, subject: string, nowMs: number): string {
  return `${policy.name}:${subject}:${windowStartMs(nowMs, policy.windowSeconds)}`
}

/** Counts one request against `policy` for `subject`. Rejects once the count exceeds the limit. */
export async function check(
  policy: Policy,
  subject: string,
  store: Store,
  nowMs: number = Date.now(),
): Promise<CheckResult> {
  const { count } = await store.hit(bucketKey(policy, subject, nowMs), policy.windowSeconds, nowMs)
  if (count > policy.limit) {
    return { ok: false, retryAfterSeconds: retryAfterSeconds(nowMs, policy.windowSeconds) }
  }
  return { ok: true }
}
