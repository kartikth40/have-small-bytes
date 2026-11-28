import type { GlobalConfig } from 'payload'

import { isEditor } from '../collections/access/isEditor'
import { revalidateGlobalHook } from '../collections/hooks/revalidate'

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  label: 'Site settings',
  access: {
    read: () => true,
    update: isEditor,
  },
  hooks: { afterChange: [revalidateGlobalHook('site-settings')] },
  fields: [
    { name: 'siteTitle', type: 'text', required: true },
    { name: 'tagline', type: 'text' },
    { name: 'defaultOgImage', type: 'upload', relationTo: 'media' },
    {
      name: 'socialLinks',
      type: 'array',
      maxRows: 10,
      fields: [
        {
          name: 'platform',
          type: 'select',
          required: true,
          options: [
            { label: 'GitHub', value: 'github' },
            { label: 'LinkedIn', value: 'linkedin' },
            { label: 'X (Twitter)', value: 'x' },
            { label: 'Mastodon', value: 'mastodon' },
            { label: 'Bluesky', value: 'bluesky' },
            { label: 'YouTube', value: 'youtube' },
            { label: 'Instagram', value: 'instagram' },
            { label: 'Email', value: 'email' },
            { label: 'RSS', value: 'rss' },
            { label: 'Website', value: 'website' },
          ],
        },
        { name: 'url', type: 'text', required: true },
      ],
    },
  ],
}
