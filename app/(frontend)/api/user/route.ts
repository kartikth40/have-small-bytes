import { handle, jsonResponse } from '@/server/http'
import { deleteReaderAccount } from '@/server/reader/deleteAccount'
import { updateOwnProfile } from '@/server/reader/profile'
import { getReaderSession } from '@/server/reader/session'
import { signUpReader } from '@/server/reader/signUp'
import { checkUsername } from '@/server/reader/usernames'
import { deleteAccountSchema, profileUpdateSchema, signUpSchema, usernameCheckSchema } from '@/server/schemas'

export const dynamic = 'force-dynamic'

/** POST { email, password, displayName, avatarId } -> 201. Policy `signup` (IP). */
export const POST = handle(
  {
    schema: signUpSchema,
    feature: 'readers',
    policies: [{ policy: 'signup', subject: 'ip' }],
  },
  async ({ input }) => {
    const { readerId } = await signUpReader(input)
    return jsonResponse({ readerId }, 201)
  },
)

/**
 * GET ?username=… -> `{ available, reason? }` (reason: `taken` | `reserved`). Live check for the
 * sign-up and profile forms; the signed-in Reader's own name counts as available. Served from the
 * 10-minute username snapshot (server/reader/usernames.ts). Policy `username-check` (IP).
 */
export const GET = handle(
  {
    schema: usernameCheckSchema,
    feature: 'readers',
    getSession: getReaderSession,
    policies: [{ policy: 'username-check', subject: 'ip' }],
  },
  async ({ input, session }) => jsonResponse(await checkUsername(input.username, session?.readerId ?? null)),
)

/** PATCH { displayName?, avatarId?, bio?, … } -> updates the signed-in Reader's own profile. */
export const PATCH = handle(
  {
    schema: profileUpdateSchema,
    feature: 'readers',
    requireSession: true,
    getSession: getReaderSession,
  },
  async ({ input, session }) => {
    const profile = await updateOwnProfile(session!.readerId, input)
    return jsonResponse(profile)
  },
)

/** DELETE {} -> deletes the signed-in Reader's account and data in one transaction. */
export const DELETE = handle(
  {
    schema: deleteAccountSchema,
    feature: 'readers',
    requireSession: true,
    getSession: getReaderSession,
  },
  async ({ session }) => {
    await deleteReaderAccount(session!.readerId)
    return jsonResponse({ ok: true })
  },
)
