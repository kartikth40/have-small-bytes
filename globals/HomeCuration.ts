import type { GlobalConfig } from 'payload'

import { isEditor } from '../collections/access/isEditor'
import { revalidateGlobalHook } from '../collections/hooks/revalidate'

export const HomeCuration: GlobalConfig = {
  slug: 'home-curation',
  label: 'Home curation',
  access: {
    read: () => true,
    update: isEditor,
  },
  hooks: { afterChange: [revalidateGlobalHook('home-curation')] },
  fields: [
    {
      name: 'lead',
      type: 'relationship',
      relationTo: 'posts',
      hasMany: false,
      admin: { description: 'Lead story. Unpublished picks are skipped on the homepage.' },
    },
    {
      name: 'secondary',
      type: 'relationship',
      relationTo: 'posts',
      hasMany: true,
      maxRows: 4,
      admin: {
        description:
          'Secondary stories in display order, up to 4. Pick at least 2. Unpublished picks are skipped on the homepage.',
      },
    },
  ],
}
