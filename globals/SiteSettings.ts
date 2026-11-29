import type { GlobalAfterChangeHook, GlobalConfig } from 'payload'

import { isEditor } from '../collections/access/isEditor'
import { revalidateGlobalHook } from '../collections/hooks/revalidate'
import { invalidateFeatures, SWITCH_DEFAULTS } from '../lib/features'

/** Drops the in-memory feature switches so the new values apply on the next request. */
const refreshFeatures: GlobalAfterChangeHook = ({ doc }) => {
  invalidateFeatures()
  return doc
}

const LIMIT_NOTE = 'Only takes effect while flags.env (or .env) allows it.'

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  label: 'Site settings',
  access: {
    read: () => true,
    update: isEditor,
  },
  hooks: { afterChange: [refreshFeatures, revalidateGlobalHook('site-settings')] },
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
    {
      // "Buy me a coffee" link and where it appears (components/support). Columns: support_url,
      // support_show_in_article, support_show_in_footer, support_show_in_panel.
      name: 'support',
      type: 'group',
      label: 'Support (Buy Me a Coffee)',
      admin: { description: 'Leave the link empty to hide it everywhere, or untick a place to hide it only there.' },
      fields: [
        {
          name: 'url',
          type: 'text',
          label: 'Support link',
          admin: { placeholder: 'https://buymeacoffee.com/your-name', description: 'Must start with https://.' },
          validate: (value: unknown) => {
            if (value === null || value === undefined || value === '') return true
            if (typeof value !== 'string') return 'Enter a link.'
            try {
              const url = new URL(value.trim())
              return url.protocol === 'https:' && !url.username && !url.password ? true : 'The link must start with https://.'
            } catch {
              return 'Enter a full link, for example https://buymeacoffee.com/your-name.'
            }
          },
        },
        {
          name: 'showInArticle',
          type: 'checkbox',
          label: 'End of each article (card with button)',
          defaultValue: true,
        },
        { name: 'showInFooter', type: 'checkbox', label: 'Footer (link under "More")', defaultValue: true },
        {
          name: 'showInPanel',
          type: 'checkbox',
          label: 'Side panel (link under Subscribe, wide screens only)',
          defaultValue: true,
        },
      ],
    },
    {
      // Live feature switches (lib/features.ts). Each one is limited by the matching line in
      // flags.env / .env: a switch can turn an allowed feature off and on, never beyond that.
      name: 'features',
      type: 'group',
      label: 'Features',
      admin: {
        description:
          'Turn site features on or off without a restart. Each switch only works while the matching flag in flags.env (or .env on the server) is true.',
      },
      fields: [
        {
          name: 'readers',
          type: 'checkbox',
          label: 'Reader accounts (sign up, sign in, profile)',
          defaultValue: SWITCH_DEFAULTS.readers,
          admin: { description: `Off also hides comments, likes and notifications. Flag: FEATURE_READERS. ${LIMIT_NOTE}` },
        },
        {
          name: 'comments',
          type: 'checkbox',
          label: 'Comments',
          defaultValue: SWITCH_DEFAULTS.comments,
          admin: { description: `Flag: FEATURE_COMMENTS. ${LIMIT_NOTE}` },
        },
        {
          name: 'likes',
          type: 'checkbox',
          label: 'Likes',
          defaultValue: SWITCH_DEFAULTS.likes,
          admin: { description: `Flag: FEATURE_LIKES. ${LIMIT_NOTE}` },
        },
        {
          name: 'notifications',
          type: 'checkbox',
          label: 'Notifications',
          defaultValue: SWITCH_DEFAULTS.notifications,
          admin: { description: `Flag: FEATURE_NOTIFICATIONS. ${LIMIT_NOTE}` },
        },
        {
          name: 'showDemoPosts',
          type: 'checkbox',
          label: 'Show demo posts',
          defaultValue: SWITCH_DEFAULTS.showDemoPosts,
          admin: {
            description: `Posts marked "Demo" appear on the site (never in the RSS feed or sitemap). Flag: SHOW_DEMO_POSTS. ${LIMIT_NOTE}`,
          },
        },
      ],
    },
  ],
}
