import type { TaskConfig } from 'payload'

type SqlPool = { query: (text: string) => Promise<{ rowCount: number | null }> }

/**
 * Deletes read notifications older than 30 days (Requirement 10.14).
 * Scheduled daily at 03:30 server time; queued by `GET /api/payload-jobs/handle-schedules`.
 * Loaded by the Payload CLI as plain Node ESM: only a type import from payload, no `@/` alias.
 */
export const cleanupNotifications: TaskConfig<{ input: object; output: { deleted: number } }> = {
  slug: 'cleanupNotifications',
  label: 'Delete read notifications older than 30 days',
  schedule: [{ cron: '30 3 * * *', queue: 'default' }],
  outputSchema: [{ name: 'deleted', type: 'number' }],
  handler: async ({ req }) => {
    const pool = (req.payload.db as unknown as { pool: SqlPool }).pool
    const result = await pool.query(
      `DELETE FROM notifications WHERE read = true AND created_at < now() - interval '30 days'`,
    )
    return { output: { deleted: result.rowCount ?? 0 } }
  },
}
