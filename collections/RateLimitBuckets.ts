import type { CollectionConfig } from 'payload'

import { denyAll } from './access/denyAll'

/** Accessed only through raw SQL by the Rate_Limiter, so every Payload operation is denied. */
export const RateLimitBuckets: CollectionConfig = {
  slug: 'rate-limit-buckets',
  dbName: 'rate_limit_buckets',
  admin: { hidden: true },
  access: {
    create: denyAll,
    read: denyAll,
    update: denyAll,
    delete: denyAll,
  },
  fields: [
    { name: 'key', type: 'text', required: true, unique: true, index: true },
    { name: 'count', type: 'number', required: true, defaultValue: 0 },
    { name: 'expiresAt', type: 'date', required: true, index: true },
  ],
}
