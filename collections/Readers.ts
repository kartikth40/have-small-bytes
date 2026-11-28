import type { CollectionAfterChangeHook, CollectionBeforeValidateHook, CollectionConfig, FieldAccess } from 'payload'

import { applyRevalidation } from '../lib/cal/revalidate'
import { PROFILE_LIMITS, SOCIAL_PLATFORMS } from '../lib/readerProfile'
import { usernameKey } from '../lib/username'

import { anyOf } from './access/anyOf'
import { isEditor, isEditorField, isEditorRequest } from './access/isEditor'
import { ownerOnly } from './access/readerOwns'
import { isSystemRequest, system } from './access/system'

const AVATAR_IDS = Array.from({ length: 12 }, (_, i) => `avatar-${String(i + 1).padStart(2, '0')}`)

/** Secret fields: never readable through Payload access, writable only by server code. */
const secretAccess: { read: FieldAccess; create: FieldAccess; update: FieldAccess } = {
  read: () => false,
  create: ({ req }) => isSystemRequest(req),
  update: ({ req }) => isSystemRequest(req),
}

/** Profile fields the Reader edits themselves (profile page, server code); read-only in the admin. */
const notEditor: FieldAccess = ({ req }) => !isEditorRequest(req)

/** Everything shown next to or about a Reader on comments. */
const PUBLIC_KEYS = ['displayName', 'avatarId', 'isAuthor', 'bio', 'location', 'pronouns', 'website', 'social', 'showEmail']

const publicSnapshot = (doc: Record<string, unknown> | null | undefined): string =>
  JSON.stringify(PUBLIC_KEYS.map((key) => doc?.[key] ?? null))

/**
 * When anything public changes (name, avatar, Author badge, profile card), expire every cached
 * comment list and article page so the change shows at once instead of after the 60 s comment
 * cache. Errors never fail the save.
 */
const refreshPublicProfile: CollectionAfterChangeHook = ({ doc, previousDoc, operation, context }) => {
  if (operation !== 'update' || context?.skipRevalidate) return doc
  if (publicSnapshot(doc) === publicSnapshot(previousDoc)) return doc
  try {
    applyRevalidation({ paths: [{ path: '/post/[slug]', type: 'page' }], tags: ['comments'] })
  } catch (error) {
    console.error(`[readers] profile revalidation failed: ${error instanceof Error ? error.message : 'unknown error'}`)
  }
  return doc
}

const lowercaseEmail: CollectionBeforeValidateHook = ({ data }) => {
  if (data && typeof data.email === 'string') {
    return { ...data, email: data.email.trim().toLowerCase() }
  }
  return data
}

/** Reader accounts. Not a Payload auth collection: NextAuth owns sessions (design section 8). */
export const Readers: CollectionConfig = {
  slug: 'readers',
  admin: { useAsTitle: 'displayName', defaultColumns: ['displayName', 'email', 'isAuthor', 'createdAt'] },
  access: {
    create: system,
    read: isEditor,
    // The Editor may open and save a Reader, but field access below limits that to `isAuthor`:
    // email and the secrets are server-only, display name and avatar belong to the Reader.
    update: anyOf(isEditor, system, ownerOnly('id')),
    delete: anyOf(isEditor, system),
  },
  hooks: { beforeValidate: [lowercaseEmail], afterChange: [refreshPublicProfile] },
  fields: [
    {
      name: 'email',
      type: 'email',
      required: true,
      unique: true,
      index: true,
      access: { read: isEditorField, update: ({ req }) => isSystemRequest(req) },
    },
    {
      name: 'displayName',
      type: 'text',
      required: true,
      minLength: 2,
      maxLength: 50,
      access: { update: notEditor },
    },
    {
      // Case- and spacing-insensitive copy of displayName (lib/username.ts). The unique index is the
      // final guard against two Readers with the same name, including concurrent sign-ups.
      name: 'displayNameKey',
      type: 'text',
      unique: true,
      index: true,
      admin: { hidden: true },
      hooks: {
        beforeChange: [
          ({ siblingData, originalDoc }) => {
            const name = (siblingData?.displayName ?? originalDoc?.displayName) as unknown
            return typeof name === 'string' ? usernameKey(name) : undefined
          },
        ],
      },
    },
    { name: 'passwordHash', type: 'text', required: true, access: secretAccess },
    {
      name: 'avatarId',
      type: 'select',
      options: AVATAR_IDS.map((id) => ({ label: id, value: id })),
      access: { update: notEditor },
    },
    {
      // Public "Author" badge on this Reader's comments. Only the Editor can set it, in the admin:
      // field access drops the value from every other create or update (sign-up, profile edits).
      name: 'isAuthor',
      label: 'Author',
      type: 'checkbox',
      defaultValue: false,
      access: { create: isEditorField, update: isEditorField },
      admin: {
        position: 'sidebar',
        description: 'Shows an "Author" badge on this reader’s comments and replies. Use it for your own reader account.',
      },
    },
    // Public profile (hover card on comments). Edited by the Reader only; read-only in the admin.
    // Values are normalised and validated by the PATCH /api/user schema (lib/readerProfile.ts).
    {
      name: 'bio',
      type: 'textarea',
      maxLength: PROFILE_LIMITS.bio,
      access: { update: notEditor },
    },
    { name: 'location', type: 'text', maxLength: PROFILE_LIMITS.location, access: { update: notEditor } },
    { name: 'pronouns', type: 'text', maxLength: PROFILE_LIMITS.pronouns, access: { update: notEditor } },
    { name: 'website', type: 'text', maxLength: PROFILE_LIMITS.website, access: { update: notEditor } },
    {
      name: 'social',
      type: 'group',
      admin: { description: 'Usernames; the site builds the links.' },
      access: { update: notEditor },
      fields: SOCIAL_PLATFORMS.map((p) => ({ name: p.key, label: p.label, type: 'text' as const, maxLength: 253 })),
    },
    {
      name: 'showEmail',
      label: 'Show email on profile card',
      type: 'checkbox',
      defaultValue: false,
      access: { update: notEditor },
    },
    { name: 'failedAttempts', type: 'number', defaultValue: 0, min: 0, access: secretAccess },
    { name: 'lockedUntil', type: 'date', access: secretAccess },
    { name: 'otpHash', type: 'text', access: secretAccess },
    { name: 'otpExpiresAt', type: 'date', access: secretAccess },
    { name: 'otpAttempts', type: 'number', defaultValue: 0, min: 0, access: secretAccess },
  ],
}
