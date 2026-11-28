/**
 * Pure account-lockout decision (12.3, 12.4). All times are epoch milliseconds
 * (a `Date` is accepted and converted).
 */
import 'server-only'

export type TimeLike = number | Date

export type LockInput = {
  failedAttempts: number
  lockedUntil: TimeLike | null | undefined
  now: TimeLike
  outcome: 'success' | 'failure'
  max: number
  lockMs: number
}

export type LockState = {
  failedAttempts: number
  /** Epoch ms, or null when the account is not locked. */
  lockedUntil: number | null
  /**
   * True when the account was locked on entry: the attempt must be rejected without verifying
   * the password, and state is returned unchanged (the lock is never extended).
   */
  rejected: boolean
}

function toMs(value: TimeLike): number {
  return value instanceof Date ? value.getTime() : value
}

export function isLocked(lockedUntil: TimeLike | null | undefined, now: TimeLike): boolean {
  return lockedUntil != null && toMs(lockedUntil) > toMs(now)
}

export function nextLockState(input: LockInput): LockState {
  const now = toMs(input.now)
  const failed = Math.max(0, Math.floor(input.failedAttempts))

  if (isLocked(input.lockedUntil, now)) {
    return { failedAttempts: failed, lockedUntil: toMs(input.lockedUntil as TimeLike), rejected: true }
  }
  if (input.outcome === 'success') {
    return { failedAttempts: 0, lockedUntil: null, rejected: false }
  }
  const attempts = failed + 1
  if (attempts >= input.max) {
    return { failedAttempts: 0, lockedUntil: now + input.lockMs, rejected: false }
  }
  return { failedAttempts: attempts, lockedUntil: null, rejected: false }
}
