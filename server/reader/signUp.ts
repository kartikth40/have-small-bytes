/**
 * Reader sign-up (design section 8). Server-only module.
 */
import 'server-only'

import config from '@payload-config'
import { getPayload } from 'payload'

import { hash } from '@/lib/auth/password'
import { emailTag, log } from '@/lib/log'
import { HttpError } from '@/server/http'
import type { SignUpInput } from '@/server/schemas'

import { assertUsernameAvailable, isUsernameUniqueViolation, rememberUsername, usernameConflict } from './usernames'

export const EMAIL_TAKEN_MESSAGE = 'an account with this email already exists'

async function emailExists(email: string): Promise<boolean> {
  const payload = await getPayload({ config })
  const found = await payload.find({
    collection: 'readers',
    where: { email: { equals: email } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    context: { system: true },
  })
  return found.docs.length > 0
}

/** Creates a Reader. Throws `HttpError(409)` when the email is already registered. */
export async function signUpReader(input: SignUpInput): Promise<{ readerId: number }> {
  await assertUsernameAvailable(input.displayName)
  if (await emailExists(input.email)) {
    log.info('signup', 'email already registered', { to: emailTag(input.email) })
    throw new HttpError(409, EMAIL_TAKEN_MESSAGE)
  }

  const passwordHash = await hash(input.password)
  const payload = await getPayload({ config })
  try {
    const created = await payload.create({
      collection: 'readers',
      data: {
        email: input.email,
        displayName: input.displayName,
        avatarId: input.avatarId as never,
        passwordHash,
        failedAttempts: 0,
      },
      depth: 0,
      overrideAccess: false,
      // Only server code can set `system`; it unlocks the secret fields and `readers.create`.
      context: { system: true },
    })
    rememberUsername(input.displayName, created.id)
    log.info('signup', 'reader created', { reader: created.id })
    return { readerId: Number(created.id) }
  } catch (error) {
    // A concurrent sign-up with the same username or email loses on the unique index.
    if (isUsernameUniqueViolation(error)) throw usernameConflict()
    if (await emailExists(input.email)) throw new HttpError(409, EMAIL_TAKEN_MESSAGE)
    throw error
  }
}
