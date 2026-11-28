import type { Access, Where } from 'payload'

import { resolveFeatures } from '../../lib/features'
import { isEditorRequest } from './isEditor'

/** Public filter for demo articles: hidden unless "Show demo posts" is on. */
export const notDemoWhere: Where = { or: [{ demo: { equals: false } }, { demo: { exists: false } }] }

/**
 * Editor reads everything. Everyone else reads only published documents, and demo articles
 * (Posts `demo` checkbox) only while the "Show demo posts" feature is on (lib/features.ts:
 * SHOW_DEMO_POSTS in flags.env / .env AND the switch in Site settings).
 */
export const publishedOnly: Access = async ({ req }) => {
  if (isEditorRequest(req)) return true
  const published: Where = { _status: { equals: 'published' } }
  const { showDemoPosts } = await resolveFeatures(req.payload)
  return showDemoPosts ? published : { and: [published, notDemoWhere] }
}
