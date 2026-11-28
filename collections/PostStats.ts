import type { CollectionConfig } from 'payload'

import { denyAll } from './access/denyAll'

/** Written only by the raw SQL in `server/counters.ts`, which bypasses collection access. */
export const PostStats: CollectionConfig = {
  slug: 'post-stats',
  dbName: 'post_stats',
  admin: { defaultColumns: ['post', 'views', 'shares'] },
  access: {
    create: denyAll,
    read: () => true,
    update: denyAll,
    delete: denyAll,
  },
  fields: [
    {
      name: 'post',
      type: 'relationship',
      relationTo: 'posts',
      required: true,
      unique: true,
      index: true,
    },
    { name: 'views', type: 'number', defaultValue: 0, min: 0, admin: { readOnly: true } },
    { name: 'shares', type: 'number', defaultValue: 0, min: 0, admin: { readOnly: true } },
  ],
}
