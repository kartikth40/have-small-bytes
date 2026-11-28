/**
 * NextAuth v4 configuration (design section 8): credentials provider, JWT sessions of at most
 * 30 days, `readerId` claim. NextAuth signs the token and always writes `exp`; this code issues
 * no tokens itself. Server-only module.
 */
import 'server-only'

import { createHmac } from 'node:crypto'

import type { AuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'

import { getFeatures } from '@/lib/cal'
import { config } from '@/lib/config'
import { getClientIp } from '@/lib/rateLimit/clientIp'
import { authenticateReader } from '@/server/reader/signIn'
import { signInSchema } from '@/server/schemas'

export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60

/**
 * Pseudonymous Google Analytics `user_id`: HMAC of the reader id with the NextAuth secret. Stable per
 * Reader (cross-device reports) but not reversible to the id, and never the email or name.
 */
function analyticsIdFor(readerId: number): string {
  return createHmac('sha256', config.nextAuthSecret ?? '').update(`ga|${readerId}`).digest('hex').slice(0, 24)
}

const AVATAR_ID_PATTERN = /^avatar-(0[1-9]|1[0-2])$/

function isAvatarId(value: unknown): value is string {
  return typeof value === 'string' && AVATAR_ID_PATTERN.test(value)
}

export const authOptions: AuthOptions = {
  secret: config.nextAuthSecret,
  session: { strategy: 'jwt', maxAge: SESSION_MAX_AGE_SECONDS },
  jwt: { maxAge: SESSION_MAX_AGE_SECONDS },
  providers: [
    CredentialsProvider({
      name: 'Email and password',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials, req) {
        if (!(await getFeatures()).readers) return null
        const parsed = signInSchema.safeParse({ email: credentials?.email, password: credentials?.password })
        if (!parsed.success) return null

        // NextAuth hands over a plain header record. The IP policy was already counted by the route wrapper.
        const headers = new Headers()
        const realIp = (req?.headers as Record<string, unknown> | undefined)?.['x-real-ip']
        if (typeof realIp === 'string') headers.set('x-real-ip', realIp)

        const result = await authenticateReader({ ...parsed.data, ip: getClientIp(headers) })
        if (result.ok) {
          // No email in the token: only the id and the display name.
          return { id: String(result.reader.readerId), name: result.reader.displayName, avatarId: result.reader.avatarId }
        }
        // NextAuth turns a thrown message into `?error=<message>` for the sign-in client.
        if (result.reason === 'locked') throw new Error('account temporarily locked')
        if (result.reason === 'rate-limited') throw new Error('too many requests')
        return null
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.readerId = Number(user.id)
        token.displayName = user.name ?? undefined
        token.avatarId = isAvatarId(user.avatarId) ? user.avatarId : null
      }
      // `useSession().update({ displayName, avatarId })` after a profile change. Only these two
      // fields are accepted, and each only when valid; anything else in the payload is ignored.
      if (trigger === 'update' && session && typeof session === 'object') {
        const update = session as { displayName?: unknown; avatarId?: unknown }
        if (typeof update.displayName === 'string') {
          const name = update.displayName.trim()
          if (name.length >= 1 && name.length <= 50) token.displayName = name
        }
        if (isAvatarId(update.avatarId)) token.avatarId = update.avatarId
      }
      // Keep the token minimal and free of personal data other than the display name.
      delete token.email
      delete token.picture
      return token
    },
    async session({ session, token }) {
      session.readerId = typeof token.readerId === 'number' ? token.readerId : undefined
      session.analyticsId = typeof token.readerId === 'number' ? analyticsIdFor(token.readerId) : undefined
      session.avatarId = isAvatarId(token.avatarId) ? token.avatarId : null
      session.user = { name: typeof token.displayName === 'string' ? token.displayName : null }
      return session
    },
  },
}
