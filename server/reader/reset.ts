/**
 * Password reset with a one-time password (10.3). Server-only module.
 *
 * Every failure (unknown email, no OTP, wrong, expired, exhausted or already used) returns the
 * same 400 message. Success clears the OTP in the same UPDATE that sets the password, guarded by
 * the OTP hash that was checked, so a code cannot be used twice even under concurrency.
 */
import 'server-only'

import { hash } from '@/lib/auth/password'
import { hashOtp, isOtpValid } from '@/lib/auth/otp'
import { getSql } from '@/lib/cal/sql'
import { emailTag, log } from '@/lib/log'
import { HttpError } from '@/server/http'
import type { ResetInput } from '@/server/schemas'

export const RESET_FAILED_MESSAGE = 'invalid or expired one-time password'

type OtpRow = {
  id: number
  otp_hash: string | null
  otp_expires_at: Date | null
  otp_attempts: string | number | null
}

export async function resetPassword(input: ResetInput): Promise<void> {
  const email = input.email.trim().toLowerCase()
  const sql = await getSql()
  const found = await sql.query<OtpRow>(
    'SELECT id, otp_hash, otp_expires_at, otp_attempts FROM readers WHERE email = $1 LIMIT 1',
    [email],
  )
  const reader = found.rows[0]
  const candidateHash = hashOtp(email, input.otp)

  const valid =
    !!reader &&
    isOtpValid({
      storedHash: reader.otp_hash,
      expiresAt: reader.otp_expires_at,
      attempts: Number(reader.otp_attempts ?? 0),
      now: Date.now(),
      candidateHash,
    })

  if (!reader || !valid) {
    if (reader && reader.otp_hash) {
      await sql.query('UPDATE readers SET otp_attempts = COALESCE(otp_attempts, 0) + 1 WHERE id = $1', [reader.id])
      log.warn('reset', 'wrong or expired code', { reader: reader.id, attempt: Number(reader.otp_attempts ?? 0) + 1 })
    } else if (reader) {
      log.info('reset', 'no active code', { reader: reader.id })
    } else {
      log.info('reset', 'no account for address', { to: emailTag(email) })
    }
    throw new HttpError(400, RESET_FAILED_MESSAGE)
  }

  const passwordHash = await hash(input.newPassword)
  const updated = await sql.query<{ id: number }>(
    `UPDATE readers SET
       password_hash = $2, otp_hash = NULL, otp_expires_at = NULL, otp_attempts = 0,
       failed_attempts = 0, locked_until = NULL, updated_at = now()
     WHERE id = $1 AND otp_hash = $3
     RETURNING id`,
    [reader.id, passwordHash, reader.otp_hash],
  )
  // Another request consumed the code first.
  if (updated.rows.length === 0) {
    log.info('reset', 'code already used', { reader: reader.id })
    throw new HttpError(400, RESET_FAILED_MESSAGE)
  }
  log.info('reset', 'password changed', { reader: reader.id })
}
