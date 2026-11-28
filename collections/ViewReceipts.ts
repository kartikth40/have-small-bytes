import type { CollectionConfig } from 'payload'

import { denyAll } from './access/denyAll'

/**
 * One row per (anonymous viewer, article, UTC day): when that viewer's view was last counted and how
 * many were counted that day. Used only through raw SQL by server/counters.ts, so every Payload
 * operation is denied. `key` is an HMAC of the day, IP and user agent plus the post id: no IP, user
 * agent or cookie is stored, and the key changes every day, so viewers cannot be followed across days.
 * Rows older than two days are deleted by the hourly cleanup job (jobs/cleanupRateLimits.ts).
 */
export const ViewReceipts: CollectionConfig = {
  slug: 'view-receipts',
  dbName: 'view_receipts',
  admin: { hidden: true },
  access: {
    create: denyAll,
    read: denyAll,
    update: denyAll,
    delete: denyAll,
  },
  fields: [
    { name: 'key', type: 'text', required: true, unique: true, index: true },
    { name: 'countedAt', type: 'date', required: true, index: true },
    { name: 'count', type: 'number', required: true, defaultValue: 1 },
  ],
}
