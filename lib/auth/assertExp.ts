/**
 * Token expiry guard (12.10). The code base issues no tokens itself (NextAuth signs and always
 * writes `exp`); this guard rejects any decoded token that lacks a numeric `exp`.
 */
import 'server-only'

export class MissingExpiryError extends Error {
  constructor(message = 'token has no numeric exp claim') {
    super(message)
    this.name = 'MissingExpiryError'
  }
}

export function hasNumericExp(token: unknown): token is { exp: number } {
  return (
    token !== null &&
    typeof token === 'object' &&
    typeof (token as { exp?: unknown }).exp === 'number' &&
    Number.isFinite((token as { exp: number }).exp)
  )
}

/**
 * Returns the token when it has a finite numeric `exp`, otherwise throws `MissingExpiryError`.
 * When `nowSeconds` is given, an `exp` at or before it is also rejected.
 */
export function assertExp<T>(token: T, nowSeconds?: number): T & { exp: number } {
  if (!hasNumericExp(token)) throw new MissingExpiryError()
  if (nowSeconds !== undefined && token.exp <= nowSeconds) throw new MissingExpiryError('token expired')
  return token as T & { exp: number }
}
