import type { Access, Where } from 'payload'

import { config } from '../../lib/config'
import { isEditorRequest } from './isEditor'

/** Public filter for demo articles: hidden unless SHOW_DEMO_POSTS is true. */
export const notDemoWhere: Where = { or: [{ demo: { equals: false } }, { demo: { exists: false } }] }

/**
 * Editor reads everything. Everyone else reads only published documents, and demo articles
 * (Posts `demo` checkbox) only while SHOW_DEMO_POSTS is true.
 */
export const publishedOnly: Access = ({ req }) => {
  if (isEditorRequest(req)) return true
  const published: Where = { _status: { equals: 'published' } }
  return config.showDemoPosts ? published : { and: [published, notDemoWhere] }
}
