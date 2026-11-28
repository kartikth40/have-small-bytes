import { handle, HttpError, jsonResponse } from '@/server/http'
import { authenticateReader, INVALID_CREDENTIALS_MESSAGE, LOCKED_MESSAGE } from '@/server/reader/signIn'
import { signInSchema } from '@/server/schemas'

export const dynamic = 'force-dynamic'

/**
 * POST { email, password } -> checks the credentials with the same operation NextAuth uses.
 * It sets no cookie: browsers sign in through NextAuth (`signIn('credentials')`).
 * The `login` (IP) policy runs in `handle`; `login-account` runs inside `authenticateReader`.
 */
export const POST = handle(
  {
    schema: signInSchema,
    feature: 'readers',
    policies: [{ policy: 'login', subject: 'ip' }],
  },
  async ({ input, ip }) => {
    const result = await authenticateReader({ ...input, ip })
    if (result.ok) return jsonResponse({ ok: true, displayName: result.reader.displayName })
    if (result.reason === 'rate-limited') {
      return jsonResponse({ error: 'too many requests' }, 429, { 'Retry-After': String(result.retryAfterSeconds) })
    }
    if (result.reason === 'locked') throw new HttpError(423, LOCKED_MESSAGE)
    throw new HttpError(401, INVALID_CREDENTIALS_MESSAGE)
  },
)
