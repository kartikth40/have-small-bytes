/**
 * Own profile: read for the profile page, and update (10.7, 11.3). Server-only module.
 *
 * The write uses `overrideAccess: false` with `context.readerId`, so the `readers` update rule
 * (`ownerOnly('id')`) independently confirms ownership. Only the fields of `profileUpdateSchema`
 * are ever sent, already normalised and validated there (lib/readerProfile.ts). Saving expires the
 * comment caches through the Readers `afterChange` hook, so the hover card updates at once.
 */
import 'server-only'

import config from '@payload-config'
import { getPayload } from 'payload'

import { SOCIAL_PLATFORMS, type SocialLinks } from '@/lib/readerProfile'
import { log } from '@/lib/log'
import { HttpError } from '@/server/http'
import type { ProfileUpdateInput } from '@/server/schemas'

import { assertUsernameAvailable, isUsernameUniqueViolation, rememberUsername, usernameConflict } from './usernames'

/** The signed-in Reader's own profile, including private values (email) for the form. */
export type ProfileView = {
  displayName: string
  avatarId: string | null
  email: string
  bio: string | null
  location: string | null
  pronouns: string | null
  website: string | null
  social: SocialLinks
  showEmail: boolean
}

type ReaderDoc = {
  displayName?: string | null
  avatarId?: string | null
  email?: string | null
  bio?: string | null
  location?: string | null
  pronouns?: string | null
  website?: string | null
  social?: Partial<Record<string, string | null>> | null
  showEmail?: boolean | null
}

function toView(doc: ReaderDoc): ProfileView {
  const social: SocialLinks = {}
  for (const p of SOCIAL_PLATFORMS) {
    const value = doc.social?.[p.key]
    if (typeof value === 'string' && value !== '') social[p.key] = value
  }
  return {
    displayName: doc.displayName ?? '',
    avatarId: doc.avatarId ?? null,
    email: doc.email ?? '',
    bio: doc.bio || null,
    location: doc.location || null,
    pronouns: doc.pronouns || null,
    website: doc.website || null,
    social,
    showEmail: doc.showEmail === true,
  }
}

/** Reads the Reader's own profile. The id comes from the verified session, never from input. */
export async function getOwnProfile(readerId: number | string): Promise<ProfileView> {
  const payload = await getPayload({ config })
  const doc = (await payload.findByID({
    collection: 'readers',
    id: readerId,
    depth: 0,
    // `readers` read access is Editor-only; this server read is scoped to the session's own id.
    overrideAccess: true,
    disableErrors: true,
  })) as ReaderDoc | null
  if (!doc) throw new HttpError(404, 'account not found')
  return toView(doc)
}

export async function updateOwnProfile(readerId: number | string, input: ProfileUpdateInput): Promise<ProfileView> {
  const data: Record<string, unknown> = {}
  if (input.displayName !== undefined) data.displayName = input.displayName
  if (input.avatarId !== undefined) data.avatarId = input.avatarId
  for (const key of ['bio', 'location', 'pronouns', 'website', 'showEmail'] as const) {
    if (input[key] !== undefined) data[key] = input[key]
  }
  if (input.social !== undefined) {
    // Always the whole group: a platform left out of the request is cleared.
    data.social = Object.fromEntries(SOCIAL_PLATFORMS.map((p) => [p.key, input.social?.[p.key] ?? null]))
  }

  if (input.displayName !== undefined) await assertUsernameAvailable(input.displayName, readerId)

  const payload = await getPayload({ config })
  try {
    await payload.update({
      collection: 'readers',
      id: readerId,
      data: data as never,
      depth: 0,
      overrideAccess: false,
      context: { readerId },
    })
    if (input.displayName !== undefined) rememberUsername(input.displayName, readerId)
    log.info('profile', 'updated', { reader: readerId, fields: Object.keys(data).join(',') })
  } catch (error) {
    // Someone took the name between the check and the write: the unique index decides.
    if (isUsernameUniqueViolation(error)) throw usernameConflict()
    const status = (error as { status?: unknown } | null)?.status
    if (status === 403 || status === 404) throw new HttpError(404, 'account not found')
    throw error
  }
  return getOwnProfile(readerId)
}
