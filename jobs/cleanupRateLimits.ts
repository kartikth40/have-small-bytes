import type { TaskConfig } from 'payload'

type SqlPool = { query: (text: string) => Promise<{ rowCount: number | null }> }

/**
 * Deletes expired Rate_Limiter buckets and view receipts older than two days (server/counters.ts).
 * Scheduled hourly (minute 0).
 * Loaded by the Payload CLI as plain Node ESM: only a type import from payload, no `@/` alias.
 */
export const cleanupRateLimits: TaskConfig<{ input: object; output: { deleted: number } }> = {
  slug: 'cleanupRateLimits',
  label: 'Delete expired rate limit buckets and view receipts',
  schedule: [{ cron: '0 * * * *', queue: 'default' }],
  outputSchema: [{ name: 'deleted', type: 'number' }],
  handler: async ({ req }) => {
    const pool = (req.payload.db as unknown as { pool: SqlPool }).pool
    const buckets = await pool.query(`DELETE FROM rate_limit_buckets WHERE expires_at < now()`)
    const receipts = await pool.query(`DELETE FROM view_receipts WHERE counted_at < now() - interval '2 days'`)
    return { output: { deleted: (buckets.rowCount ?? 0) + (receipts.rowCount ?? 0) } }
  },
}
