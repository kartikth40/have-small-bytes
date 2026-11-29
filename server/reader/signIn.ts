/**
 * Credential check shared by NextAuth `authorize` and `POST /api/login` (design section 8, D-10).
 * Server-only module.
 *
 * Order: account limiter -> lookup -> lock check (password is NOT verified while locked and
 * `locked_until` is never extended, 12.4) -> bcrypt verify against the stored hash or a dummy
 * hash -> atomic failed-attempt update (12.3) or reset on success.
 */
import 'server-only'

import { verifyOrDummy } from '@/lib/auth/password'
import { isLocked } from '@/lib/auth/lockout'
import { getSql } from '@/lib/cal/sql'
import { config } from '@/lib/config'
import { emailTag, log } from '@/lib/log'
import { checkPolicy, type PolicyName } from '@/lib/rateLimit/policies'
import type { CheckResult } from '@/lib/rateLimit/window'

export type AuthenticatedReader = { readerId: number; displayName: string; avatarId: string | null }

export type AuthenticateResult =
  | { ok: true; reader: AuthenticatedReader }
  | { ok: false; reason: 'invalid' }
  | { ok: false; reason: 'locked' }
  | { ok: false; reason: 'rate-limited'; retryAfterSeconds: number }

export type AuthenticateOptions = {
  /** Also count the `login` (IP) policy here. Routes that already applied it leave this false. */
  checkIp?: boolean
  /** Test seam. Defaults to `checkPolicy`. */
  limiter?: (name: PolicyName, subject: string) => Promise<CheckResult>
  /** Test seam. Defaults to the configured maximum. */
  maxAttempts?: number
  /** Test seam. Defaults to the configured lock duration. */
  lockMinutes?: number
}

type ReaderRow = {
  id: number
  display_name: string
  avatar_id?: string | null
  password_hash: string
  locked_until: Date | null
}

export const INVALID_CREDENTIALS_MESSAGE = 'invalid email or password'
export const LOCKED_MESSAGE = 'account temporarily locked'

export async function authenticateReader(
  input: { email: string; password: string; ip: string },
  options: AuthenticateOptions = {},
): Promise<AuthenticateResult> {
  const email = input.email.trim().toLowerCase()
  const limiter = options.limiter ?? ((name, subject) => checkPolicy(name, subject))

  if (options.checkIp) {
    const byIp = await limiter('login', input.ip)
    if (!byIp.ok) {
      log.warn('auth', 'sign-in rate limited', { by: 'ip', ip: input.ip })
      return { ok: false, reason: 'rate-limited', retryAfterSeconds: byIp.retryAfterSeconds }
    }
  }
  const byAccount = await limiter('login-account', email)
  if (!byAccount.ok) {
    log.warn('auth', 'sign-in rate limited', { by: 'account', to: emailTag(email), ip: input.ip })
    return { ok: false, reason: 'rate-limited', retryAfterSeconds: byAccount.retryAfterSeconds }
  }

  const sql = await getSql()
  const found = await sql.query<ReaderRow>(
    'SELECT id, display_name, avatar_id, password_hash, locked_until FROM readers WHERE email = $1 LIMIT 1',
    [email],
  )
  const reader = found.rows[0]

  // A locked account is rejected without verifying the password; the lock is not extended.
  if (reader && isLocked(reader.locked_until, Date.now())) {
    log.warn('auth', 'sign-in refused: account locked', { reader: reader.id, ip: input.ip })
    return { ok: false, reason: 'locked' }
  }

  const passwordOk = await verifyOrDummy(input.password, reader?.password_hash)

  if (!reader || !passwordOk) {
    if (reader) {
      const max = options.maxAttempts ?? config.loginMaxAttempts
      const lockSeconds = (options.lockMinutes ?? config.loginLockMinutes) * 60
      // One statement: increment, and lock + reset the counter at the maximum. Rows that became
      // locked in the meantime are left untouched.
      const updated = await sql.query<{ locked: boolean }>(
        `UPDATE readers SET
           failed_attempts = CASE WHEN COALESCE(failed_attempts, 0) + 1 >= $2::int THEN 0
                                  ELSE COALESCE(failed_attempts, 0) + 1 END,
           locked_until = CASE WHEN COALESCE(failed_attempts, 0) + 1 >= $2::int
                               THEN now() + make_interval(secs => $3::double precision)
                               ELSE NULL END
         WHERE id = $1 AND (locked_until IS NULL OR locked_until <= now())
         RETURNING locked_until IS NOT NULL AS locked`,
        [reader.id, max, lockSeconds],
      )
      if (updated.rows[0]?.locked) {
        log.warn('auth', 'account locked after failed sign-ins', { reader: reader.id, ip: input.ip, minutes: lockSeconds / 60 })
      } else {
        log.info('auth', 'sign-in failed: wrong password', { reader: reader.id, ip: input.ip })
      }
    } else {
      log.info('auth', 'sign-in failed: no account', { to: emailTag(email), ip: input.ip })
    }
    return { ok: false, reason: 'invalid' }
  }

  await sql.query(
    `UPDATE readers SET failed_attempts = 0, locked_until = NULL
     WHERE id = $1 AND (COALESCE(failed_attempts, 0) <> 0 OR locked_until IS NOT NULL)`,
    [reader.id],
  )
  log.info('auth', 'signed in', { reader: reader.id, ip: input.ip })
  return { ok: true, reader: { readerId: reader.id, displayName: reader.display_name, avatarId: reader.avatar_id ?? null } }
}
