import type { CollectionConfig, RelationshipFieldSingleValidation } from 'payload'

import { config } from '../lib/config'
import { anyOf } from './access/anyOf'
import { isEditor } from './access/isEditor'
import { ownerCreate, ownerOnly } from './access/readerOwns'

const idOf = (value: unknown): number | string | undefined => {
  if (value !== null && typeof value === 'object') return (value as { id?: number | string }).id
  return value as number | string | undefined
}

/** A reply must target a top-level comment on the same post. */
const validateParent: RelationshipFieldSingleValidation = async (value, { req, siblingData }) => {
  const parentId = idOf(value)
  if (parentId === undefined || parentId === null) return true
  const parent = await req.payload.findByID({
    collection: 'comments',
    id: parentId,
    depth: 0,
    req,
    overrideAccess: true,
    disableErrors: true,
  })
  if (!parent) return 'The parent comment does not exist.'
  if (parent.parent) return 'Replies are allowed on top-level comments only.'
  const postId = idOf((siblingData as { post?: unknown } | undefined)?.post)
  if (postId !== undefined && String(idOf(parent.post)) !== String(postId)) {
    return 'The parent comment belongs to a different post.'
  }
  return true
}

export const Comments: CollectionConfig = {
  slug: 'comments',
  admin: { useAsTitle: 'body', defaultColumns: ['body', 'post', 'reader', 'createdAt'] },
  access: {
    create: ownerCreate('reader'),
    read: isEditor,
    update: ownerOnly('reader'),
    delete: anyOf(isEditor, ownerOnly('reader')),
  },
  indexes: [{ fields: ['post', 'createdAt'] }],
  fields: [
    { name: 'post', type: 'relationship', relationTo: 'posts', required: true, index: true },
    { name: 'reader', type: 'relationship', relationTo: 'readers', required: true, index: true },
    {
      name: 'parent',
      type: 'relationship',
      relationTo: 'comments',
      index: true,
      validate: validateParent,
    },
    {
      name: 'body',
      type: 'textarea',
      required: true,
      maxLength: config.commentMaxLength,
    },
    { name: 'editedAt', type: 'date' },
    {
      // Set when the author deletes a top-level comment that still has replies: the body is cleared and
      // the comment shows as "deleted" so the replies keep their thread. Removed for good with its last reply.
      name: 'deletedAt',
      type: 'date',
      index: true,
      admin: { readOnly: true, description: 'Set when the author deleted this comment while it had replies.' },
    },
  ],
}
