import type { Access, FieldAccess, PayloadRequest } from 'payload'

/** True when the request is authenticated as the Editor (a `users` document). */
export const isEditorRequest = (req: PayloadRequest): boolean => req.user?.collection === 'users'

/** Collection/global access: Editor only. */
export const isEditor: Access = ({ req }) => isEditorRequest(req)

/** Field access: Editor only. */
export const isEditorField: FieldAccess = ({ req }) => isEditorRequest(req)
