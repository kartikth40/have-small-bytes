import type { Access, PayloadRequest } from 'payload'

/**
 * Reader id placed on `req.context` by server code after the NextAuth session is verified.
 * `req.context` is created in memory per request, so a REST or GraphQL caller cannot set it.
 */
export const getReaderId = (req: PayloadRequest): number | string | null => {
  const readerId = (req.context as { readerId?: unknown } | undefined)?.readerId
  return typeof readerId === 'string' || typeof readerId === 'number' ? readerId : null
}

/**
 * Read/update/delete access: the document's `field` must equal `req.context.readerId`.
 * Returns a `where` constraint, so the owner check is applied inside the query.
 */
export const ownerOnly =
  (field: string): Access =>
  ({ req }) => {
    const readerId = getReaderId(req)
    if (readerId === null) return false
    return { [field]: { equals: readerId } }
  }

/**
 * Create access: `data[field]` must equal `req.context.readerId`.
 * A `where` result is meaningless on create, so this compares the incoming data.
 */
export const ownerCreate =
  (field: string): Access =>
  ({ data, req }) => {
    const readerId = getReaderId(req)
    if (readerId === null) return false
    const value = (data as Record<string, unknown> | undefined)?.[field]
    const submitted =
      value !== null && typeof value === 'object' ? (value as { id?: unknown }).id : value
    return submitted !== undefined && String(submitted) === String(readerId)
  }
