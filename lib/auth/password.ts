import 'server-only'

import { compare, hash as bcryptHash } from 'bcryptjs'

export const BCRYPT_COST = 12
export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 72

/** 8 to 72 characters, and at most 72 UTF-8 bytes (bcrypt truncates beyond that). */
export function isValidPassword(plain: string): boolean {
  return (
    plain.length >= PASSWORD_MIN_LENGTH &&
    plain.length <= PASSWORD_MAX_LENGTH &&
    Buffer.byteLength(plain, 'utf8') <= PASSWORD_MAX_LENGTH
  )
}

export async function hash(plain: string): Promise<string> {
  if (!isValidPassword(plain)) throw new RangeError('password must be 8 to 72 characters')
  return bcryptHash(plain, BCRYPT_COST)
}

/** Compares a password with a stored hash. A malformed stored hash yields false. */
export async function verify(plain: string, storedHash: string): Promise<boolean> {
  try {
    return await compare(plain, storedHash)
  } catch {
    return false
  }
}

let dummyHash: Promise<string> | undefined

/**
 * Fixed cost-12 hash of a constant, created once per process. Verifying against it for unknown
 * emails keeps response time close to the known-email path.
 */
export function getDummyHash(): Promise<string> {
  dummyHash ??= bcryptHash('hsb-dummy-password-not-a-credential', BCRYPT_COST)
  return dummyHash
}

/** Verifies against the reader's hash, or against the dummy hash when there is none. Never true without a hash. */
export async function verifyOrDummy(plain: string, storedHash: string | null | undefined): Promise<boolean> {
  if (storedHash) return verify(plain, storedHash)
  await verify(plain, await getDummyHash())
  return false
}
