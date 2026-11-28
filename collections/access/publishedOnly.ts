import type { Access } from 'payload'

import { isEditorRequest } from './isEditor'

/** Editor reads everything. Everyone else reads only published documents. */
export const publishedOnly: Access = ({ req }) => {
  if (isEditorRequest(req)) return true
  return { _status: { equals: 'published' } }
}
