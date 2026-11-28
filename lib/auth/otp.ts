import 'server-only'

import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'

import { config } from '../config'

export const MAX_OTP_ATTEMPTS = 5
export const MAX_OTP_TTL_MINUTES = 15

/** Six random digits from the crypto RNG, zero padded. */
export function generateOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0')
}

function requireSecret(secret: string | undefined): string {
  if (!secret) throw new Error('OTP_SECRET is not configured')
  return secret
}

/** `HMAC_SHA256(OTP_SECRET, email + ':' + otp)` as hex. The email is trimmed and lowercased. */
export function hashOtp(email: string, otp: string, secret: string | undefined = config.otpSecret): string {
  return createHmac('sha256', requireSecret(secret)).update(`${email.trim().toLowerCase()}:${otp}`).digest('hex')
}

/** Same work as `hashOtp`, used for unknown addresses so timing does not reveal registration. */
export function dummyHashOtp(secret: string | undefined = config.otpSecret): string {
  return hashOtp('unknown@invalid.example', '000000', secret)
}

/** Expiry timestamp (epoch ms) for an OTP issued at `now`; the TTL is capped at 15 minutes. */
export function otpExpiresAtMs(now: number, ttlMinutes: number = config.otpTtlMinutes): number {
  return now + Math.min(Math.max(ttlMinutes, 1), MAX_OTP_TTL_MINUTES) * 60_000
}

export type OtpCheck = {
  storedHash: string | null | undefined
  expiresAt: number | Date | null | undefined
  attempts: number
  now: number | Date
  candidateHash: string
}

function ms(value: number | Date): number {
  return value instanceof Date ? value.getTime() : value
}

/**
 * Pure validity check (10.2, 10.3): a stored hash exists, the OTP has not expired, fewer than
 * 5 attempts were used, and the hashes match in constant time. An expiry more than 15 minutes
 * in the future cannot come from a legitimate issue and is rejected.
 */
export function isOtpValid(input: OtpCheck): boolean {
  if (!input.storedHash || input.expiresAt == null) return false
  const now = ms(input.now)
  const expiresAt = ms(input.expiresAt)
  if (!Number.isFinite(expiresAt) || !Number.isFinite(now)) return false
  if (now > expiresAt) return false
  if (expiresAt - now > MAX_OTP_TTL_MINUTES * 60_000) return false
  if (!(input.attempts < MAX_OTP_ATTEMPTS)) return false

  const a = Buffer.from(input.storedHash, 'utf8')
  const b = Buffer.from(input.candidateHash, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}
