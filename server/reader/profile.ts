/**
 * Own-profile update (10.7, 11.3). Server-only module.
 *
 * The write uses `overrideAccess: false` with `context.readerId`, so the `readers` update rule
 * (`ownerOnly('id')`) independently confirms ownership. Only `displayName` and `avatarId` are
 * ever sent; the avatar is restricted to the fixed set by `profileUpdateSchema`.
 */
import 'server-only'

import config from '@payload-config'
import { getPayload } from 'payload'

import { HttpError } from '@/server/http'
import type { ProfileUpdateInput } from '@/server/schemas'

export type ProfileView = { displayName: string; avatarId: string | null }

export async function updateOwnProfile(readerId: number | string, input: ProfileUpdateInput): Promise<ProfileView> {
  const data: { displayName?: string; avatarId?: never } = {}
  if (input.displayName !== undefined) data.displayName = input.displayName
  if (input.avatarId !== undefined) data.avatarId = input.avatarId as never

  const payload = await getPayload({ config })
  try {
    const updated = await payload.update({
      collection: 'readers',
      id: readerId,
      data,
      depth: 0,
      overrideAccess: false,
      context: { readerId },
    })
    return { displayName: updated.displayName, avatarId: updated.avatarId ?? null }
  } catch (error) {
    const status = (error as { status?: unknown } | null)?.status
    if (status === 403 || status === 404) throw new HttpError(404, 'account not found')
    throw error
  }
}
