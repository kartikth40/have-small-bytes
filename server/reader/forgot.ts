/**
 * Password-reset OTP issue (10.2, 10.4). Server-only module.
 *
 * The caller always answers 202 with `FORGOT_RESPONSE`, whether or not the address is
 * registered. The email is sent without awaiting; unknown addresses cost one dummy HMAC.
 */
import 'server-only'

import { dummyHashOtp, generateOtp, hashOtp, otpExpiresAtMs } from '@/lib/auth/otp'
import { BRAND } from '@/lib/brand'
import { getSql } from '@/lib/cal/sql'
import { config } from '@/lib/config'
import { emailTag, log } from '@/lib/log'
import { sendEmail } from '@/server/email'

export const FORGOT_RESPONSE = { message: 'If the address is registered, a code has been sent.' } as const

export async function requestPasswordReset(emailInput: string): Promise<void> {
  const email = emailInput.trim().toLowerCase()
  const sql = await getSql()
  const found = await sql.query<{ id: number }>('SELECT id FROM readers WHERE email = $1 LIMIT 1', [email])
  const reader = found.rows[0]

  if (!reader) {
    dummyHashOtp()
    // The client gets the same 202 either way; the log says why no email went out.
    log.info('forgot', 'no account for address, nothing sent', { to: emailTag(email) })
    return
  }

  const otp = generateOtp()
  const now = Date.now()
  const expiresAt = new Date(otpExpiresAtMs(now, config.otpTtlMinutes))
  await sql.query(
    'UPDATE readers SET otp_hash = $2, otp_expires_at = $3, otp_attempts = 0, updated_at = now() WHERE id = $1',
    [reader.id, hashOtp(email, otp), expiresAt],
  )

  log.info('forgot', 'reset code issued', { reader: reader.id, to: emailTag(email) })
  // Not awaited, so response time does not depend on the email provider. Errors are logged
  // without the address or the code.
  void sendEmail({
    to: email,
    subject: `Your ${BRAND.name} blog password reset code`,
    text:
      `Your one-time code is ${otp}.\n\n` +
      `It expires in ${config.otpTtlMinutes} minutes and can be used once. ` +
      `If you did not request it, you can ignore this email.`,
  }).catch((error: unknown) => {
    log.error('forgot', 'email send failed', error, { reader: reader.id })
  })
}
