/**
 * Raw SQL access through the Payload Postgres adapter's `pg` pool.
 * Used only for queries Payload's Local API cannot express (full-text search, grouped counts).
 * Raw SQL bypasses collection access, so every query here must filter `_status = 'published'` itself
 * and pass user input only as bind parameters.
 *
 * Server-only module.
 */
import 'server-only'

import config from '@payload-config'
import { getPayload } from 'payload'

export type SqlRunner = {
  query: <R extends object>(text: string, values?: readonly unknown[]) => Promise<{ rows: R[] }>
}

export async function getSql(): Promise<SqlRunner> {
  const payload = await getPayload({ config })
  // `payload.db.pool` is the node-postgres Pool (see @payloadcms/db-postgres PostgresAdapter).
  const pool = (payload.db as unknown as { pool: SqlRunner }).pool
  return {
    query: <R extends object>(text: string, values: readonly unknown[] = []) =>
      pool.query<R>(text, values as unknown[]),
  }
}
