import { createHash } from 'node:crypto'

/** Number of hex characters of the SHA-256 digest used as the base name. */
export const HASH_LENGTH = 12

/** First 12 lowercase hex characters of the SHA-256 of the given bytes. */
export function hash12(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex').slice(0, HASH_LENGTH)
}
