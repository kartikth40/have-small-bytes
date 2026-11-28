import type { CollectionConfig } from 'payload'

import { anyOf } from './access/anyOf'
import { isEditor } from './access/isEditor'
import { ownerOnly } from './access/readerOwns'
import { system } from './access/system'

export const Notifications: CollectionConfig = {
  slug: 'notifications',
  admin: { defaultColumns: ['recipient', 'type', 'read', 'createdAt'] },
  access: {
    create: system,
    read: anyOf(ownerOnly('recipient'), isEditor),
    // Only `read` may change; the server operation enforces that.
    update: ownerOnly('recipient'),
    delete: anyOf(ownerOnly('recipient'), isEditor, system),
  },
  indexes: [{ fields: ['recipient', 'read', 'createdAt'] }],
  fields: [
    { name: 'recipient', type: 'relationship', relationTo: 'readers', required: true, index: true },
    { name: 'actor', type: 'relationship', relationTo: 'readers' },
    {
      name: 'type',
      type: 'select',
      required: true,
      options: [
        { label: 'Like', value: 'like' },
        { label: 'Comment', value: 'comment' },
        { label: 'Reply', value: 'reply' },
      ],
    },
    { name: 'post', type: 'relationship', relationTo: 'posts', required: true },
    { name: 'comment', type: 'relationship', relationTo: 'comments' },
    { name: 'read', type: 'checkbox', defaultValue: false },
  ],
}
