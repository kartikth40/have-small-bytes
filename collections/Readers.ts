import type { CollectionBeforeValidateHook, CollectionConfig, FieldAccess } from 'payload'

import { anyOf } from './access/anyOf'
import { isEditor, isEditorField } from './access/isEditor'
import { ownerOnly } from './access/readerOwns'
import { isSystemRequest, system } from './access/system'

const AVATAR_IDS = Array.from({ length: 12 }, (_, i) => `avatar-${String(i + 1).padStart(2, '0')}`)

/** Secret fields: never readable through Payload access, writable only by server code. */
const secretAccess: { read: FieldAccess; create: FieldAccess; update: FieldAccess } = {
  read: () => false,
  create: ({ req }) => isSystemRequest(req),
  update: ({ req }) => isSystemRequest(req),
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
    update: anyOf(system, ownerOnly('id')),
    delete: anyOf(isEditor, system),
  },
  hooks: { beforeValidate: [lowercaseEmail] },
  fields: [
    {
      name: 'email',
      type: 'email',
      required: true,
      unique: true,
      index: true,
      access: { read: isEditorField, update: ({ req }) => isSystemRequest(req) },
    },
    { name: 'displayName', type: 'text', required: true, minLength: 2, maxLength: 50 },
    { name: 'passwordHash', type: 'text', required: true, access: secretAccess },
    {
      name: 'avatarId',
      type: 'select',
      options: AVATAR_IDS.map((id) => ({ label: id, value: id })),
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
    { name: 'failedAttempts', type: 'number', defaultValue: 0, min: 0, access: secretAccess },
    { name: 'lockedUntil', type: 'date', access: secretAccess },
    { name: 'otpHash', type: 'text', access: secretAccess },
    { name: 'otpExpiresAt', type: 'date', access: secretAccess },
    { name: 'otpAttempts', type: 'number', defaultValue: 0, min: 0, access: secretAccess },
  ],
}
