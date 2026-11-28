import 'server-only'

import { createHmac, timingSafeEqual } from 'node:crypto'

import { config } from '@/lib/config'

/**
 * Draft_Preview_Link token (design section 6, D-3): a stateless signed token.
 * Format: `base64url(JSON {p: postId, e: expiry in epoch seconds}) + '.' + base64url(HMAC-SHA256)`.
 * No cookie and no server state.
 */

export const PREVIEW_TOKEN_TTL_SECONDS = 3600

type Payload = { p: string; e: number }

const b64url = (buf: Buffer): string => buf.toString('base64url')

function mac(body: string): Buffer | null {
  const secret = config.previewSecret
  if (!secret) return null
  return createHmac('sha256', secret).update(body).digest()
}

/** Signs a token for `postId`. `now` is epoch milliseconds (default `Date.now()`). */
export function sign(postId: string, now: number = Date.now()): string {
  const payload: Payload = { p: postId, e: Math.floor(now / 1000) + PREVIEW_TOKEN_TTL_SECONDS }
  const body = b64url(Buffer.from(JSON.stringify(payload), 'utf8'))
  const signature = mac(body)
  if (!signature) throw new Error('PREVIEW_SECRET is not configured')
  return `${body}.${b64url(signature)}`
}

/** Returns the post id for a valid, unexpired token, otherwise null. Never throws. */
export function verify(token: string, now: number = Date.now()): { postId: string } | null {
  try {
    if (typeof token !== 'string') return null
    const parts = token.split('.')
    if (parts.length !== 2) return null
    const [body, sig] = parts as [string, string]
    const expected = mac(body)
    if (!expected) return null
    const given = Buffer.from(sig, 'base64url')
    if (given.length !== expected.length) return null
    if (!timingSafeEqual(given, expected)) return null

    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<Payload>
    if (typeof payload.p !== 'string' || payload.p === '') return null
    if (typeof payload.e !== 'number' || !Number.isFinite(payload.e)) return null
    if (Math.floor(now / 1000) >= payload.e) return null
    return { postId: payload.p }
  } catch {
    return null
  }
}
