import 'server-only'

import type { HitResult, Store } from './window'

/** Minimal query function, satisfied by `pg.Pool#query` (`payload.db.pool`). */
export type PgQuery = (text: string, values: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>

/** Single atomic statement (12.9 style): no prior read, no lost increments. Parameterised. */
export const HIT_SQL = `INSERT INTO rate_limit_buckets (key, count, expires_at)
VALUES ($1, 1, to_timestamp($2::double precision))
ON CONFLICT (key) DO UPDATE SET count = rate_limit_buckets.count + 1
RETURNING count`

export function createPgStore(query: PgQuery): Store {
  return {
    async hit(key, windowSeconds, nowMs): Promise<HitResult> {
      const windowMs = windowSeconds * 1000
      const windowEndsAtMs = (Math.floor(nowMs / windowMs) + 1) * windowMs
      const result = await query(HIT_SQL, [key, windowEndsAtMs / 1000])
      const count = Number(result.rows[0]?.count)
      if (!Number.isFinite(count)) throw new Error('rate limiter: no count returned')
      return { count, windowEndsAtMs }
    },
  }
}

let defaultStore: Store | undefined

/** Store backed by the Payload Postgres pool. Payload is imported lazily to keep this module light. */
export function getPgStore(): Store {
  if (!defaultStore) {
    defaultStore = {
      async hit(key, windowSeconds, nowMs) {
        const [{ default: payloadConfig }, { getPayload }] = await Promise.all([
          import('@payload-config'),
          import('payload'),
        ])
        const payload = await getPayload({ config: payloadConfig })
        const pool = (payload.db as unknown as { pool: { query: PgQuery } }).pool
        return createPgStore((text, values) => pool.query(text, values)).hit(key, windowSeconds, nowMs)
      },
    }
  }
  return defaultStore
}
