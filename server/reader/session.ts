/**
 * Reader session lookup (design section 8). Server-only module.
 *
 * Reads the NextAuth JWT from the request cookies with `getToken`, requires a numeric `exp`
 * (12.10) and a `readerId` claim, and confirms that the Reader still exists, so a token that
 * outlives a deleted account is not accepted.
 */
import 'server-only'

import { getToken } from 'next-auth/jwt'
import type { NextRequest } from 'next/server'

import { assertExp } from '@/lib/auth/assertExp'
import { getSql } from '@/lib/cal/sql'
import { config } from '@/lib/config'

/** Parses a Cookie header into a Map keyed by cookie name (the shape `getToken` accepts). */
function parseCookieHeader(header: string | null): Map<string, string> {
  const out = new Map<string, string>()
  if (!header) return out
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index < 1) continue
    const name = part.slice(0, index).trim()
    let value = part.slice(index + 1).trim()
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) value = value.slice(1, -1)
    try {
      value = decodeURIComponent(value)
    } catch {
      // Keep the raw value.
    }
    if (name && !out.has(name)) out.set(name, value)
  }
  return out
}

async function readerExists(readerId: number): Promise<boolean> {
  const sql = await getSql()
  const result = await sql.query<{ id: number }>('SELECT id FROM readers WHERE id = $1', [readerId])
  return result.rows.length > 0
}

/** Returns `{ readerId }` for a valid, unexpired NextAuth session of an existing Reader, else null. */
export async function getReaderSession(request: Request): Promise<{ readerId: number } | null> {
  const secret = config.nextAuthSecret
  if (!secret) return null

  // `getToken` reads `req.cookies` and `req.headers`; a plain `Request` has no `cookies`.
  const req = { headers: request.headers, cookies: parseCookieHeader(request.headers.get('cookie')) }

  let token: Awaited<ReturnType<typeof getToken>>
  try {
    token = await getToken({
      req: req as unknown as NextRequest,
      secret,
      secureCookie: config.nextAuthUrl?.startsWith('https://') ?? false,
    })
  } catch {
    return null
  }
  if (!token) return null

  try {
    assertExp(token, Math.floor(Date.now() / 1000))
  } catch {
    return null
  }

  const raw = token.readerId
  const readerId = typeof raw === 'number' ? raw : typeof raw === 'string' && /^\d{1,15}$/.test(raw) ? Number(raw) : NaN
  if (!Number.isSafeInteger(readerId) || readerId <= 0) return null

  if (!(await readerExists(readerId))) return null
  return { readerId }
}
