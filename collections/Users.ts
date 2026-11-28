import { APIError } from 'payload'
import type { Access, CollectionBeforeValidateHook, CollectionConfig, TextFieldSingleValidation } from 'payload'

import { denyAll } from './access/denyAll'
import { isEditorRequest } from './access/isEditor'

/** Create is allowed only while no Editor exists (Requirement 2.13). */
const createWhenNoUsers: Access = async ({ req }) => {
  const { totalDocs } = await req.payload.count({ collection: 'users', req, overrideAccess: true })
  return totalDocs === 0
}

/** The Editor may read and update only their own document. */
const selfOnly: Access = ({ req }) => {
  if (!isEditorRequest(req) || !req.user) return false
  return { id: { equals: req.user.id } }
}

/** Rejects creating a second user, including requests that bypass access control. */
const rejectSecondUser: CollectionBeforeValidateHook = async ({ operation, req }) => {
  if (operation !== 'create') return
  const { totalDocs } = await req.payload.count({ collection: 'users', req, overrideAccess: true })
  if (totalDocs >= 1) {
    throw new APIError('Only one Editor account is allowed.', 400, undefined, true)
  }
}

const isHttpUrl = (value: string): boolean => {
  try {
    const { protocol } = new URL(value)
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

const optionalUrl: TextFieldSingleValidation = (value) => {
  if (!value) return true
  return isHttpUrl(value) || 'Enter a valid http or https URL.'
}

const requiredUrl: TextFieldSingleValidation = (value) => {
  if (!value) return 'URL is required.'
  return isHttpUrl(value) || 'Enter a valid http or https URL.'
}

/** The single Editor (tasks 3.8 and 5.14). `email` and `password` are added by Payload auth. */
export const Users: CollectionConfig = {
  slug: 'users',
  admin: { useAsTitle: 'email' },
  auth: {
    maxLoginAttempts: 5,
    lockTime: 15 * 60 * 1000,
    tokenExpiration: 7200,
  },
  access: {
    create: createWhenNoUsers,
    read: selfOnly,
    update: selfOnly,
    delete: denyAll,
  },
  hooks: {
    beforeValidate: [rejectSecondUser],
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'bio', type: 'textarea' },
    { name: 'avatar', type: 'upload', relationTo: 'media' },
    { name: 'website', type: 'text', validate: optionalUrl },
    {
      name: 'social',
      type: 'array',
      fields: [
        { name: 'platform', type: 'text', required: true },
        { name: 'url', type: 'text', required: true, validate: requiredUrl },
      ],
    },
  ],
}
