import type { Access, PayloadRequest } from 'payload'

/** True only when server code set `req.context.system = true`. Clients cannot set it. */
export const isSystemRequest = (req: PayloadRequest): boolean =>
  (req.context as { system?: unknown } | undefined)?.system === true

export const system: Access = ({ req }) => isSystemRequest(req)
