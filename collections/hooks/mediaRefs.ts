import type { CollectionBeforeChangeHook } from 'payload'

import { collectMediaIds } from '../../lib/mediaRefs'

/**
 * `beforeChange`: fills the hidden `mediaRefs` relationship with every media id the Article uses:
 * `coverImage`, `seo.image`, and each upload node or figure block in `content` (5.19, 5.20).
 * Missing keys fall back to the stored document so partial updates do not drop references.
 */
export const maintainMediaRefs: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  if (!data) return data
  const source = (key: 'coverImage' | 'content') => (key in data ? data[key] : originalDoc?.[key])
  const seo = 'seo' in data ? data.seo : originalDoc?.seo
  const mediaRefs = collectMediaIds({ coverImage: source('coverImage'), content: source('content'), seo })
  return { ...data, mediaRefs }
}
