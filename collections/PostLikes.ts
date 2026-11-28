import type { CollectionConfig } from 'payload'

import { anyOf } from './access/anyOf'
import { denyAll } from './access/denyAll'
import { isEditor } from './access/isEditor'
import { ownerCreate, ownerOnly } from './access/readerOwns'

export const PostLikes: CollectionConfig = {
  slug: 'post-likes',
  dbName: 'post_likes',
  admin: { defaultColumns: ['post', 'reader', 'createdAt'] },
  access: {
    create: ownerCreate('reader'),
    read: isEditor,
    update: denyAll,
    delete: anyOf(isEditor, ownerOnly('reader')),
  },
  indexes: [{ fields: ['post', 'reader'], unique: true }],
  fields: [
    { name: 'post', type: 'relationship', relationTo: 'posts', required: true, index: true },
    { name: 'reader', type: 'relationship', relationTo: 'readers', required: true },
  ],
}
