/**
 * Article counters (Requirements 7.13, 12.6, 12.9).
 *
 * One atomic statement per counter: no prior read, no lost increments under concurrency, and no write
 * to `posts`, so `posts.updated_at` does not change. `post_stats.post_id` has a unique index and a
 * foreign key, so callers verify the article is published first (see `requirePublishedPost`).
 *
 * Server-only module.
 */
import 'server-only'

import { createHmac } from 'node:crypto'

import { getPublishedPostRef } from '@/lib/cal/comments'
import { getSql } from '@/lib/cal/sql'
import { config } from '@/lib/config'
import { HttpError } from '@/server/http'

export const SHARE_SQL = `INSERT INTO post_stats (post_id, views, shares, updated_at, created_at)
VALUES ($1, 0, 1, now(), now())
ON CONFLICT (post_id) DO UPDATE SET shares = post_stats.shares + 1, updated_at = now()
RETURNING shares`

/** 404 unless the article exists and is published. */
export async function requirePublishedPost(postId: number): Promise<void> {
  if (!(await getPublishedPostRef(postId))) throw new HttpError(404, 'not found')
}

async function increment(sqlText: string, column: 'views' | 'shares', postId: number): Promise<number> {
  const sql = await getSql()
  const result = await sql.query<Record<string, unknown>>(sqlText, [postId])
  const value = Number(result.rows[0]?.[column])
  if (!Number.isFinite(value)) throw new Error('counter: no value returned')
  return value
}

/** A repeat view by the same viewer counts again only after this long (a re-read, not a refresh). */
export const VIEW_COOLDOWN_SECONDS = 30 * 60
/** At most this many counted views per viewer, article and UTC day. */
export const VIEW_DAILY_CAP = 4

/**
 * Counts the view and the receipt in one statement. The receipt upsert returns a row only when this
 * viewer may be counted (new today, or cooldown over and under the daily cap); the `post_stats`
 * increment selects from it, so it runs only then. Concurrent duplicates race on the unique `key`
 * and only one of them gets the row.
 */
export const DEDUPED_VIEW_SQL = `WITH receipt AS (
  INSERT INTO view_receipts (key, counted_at, count, updated_at, created_at)
  VALUES ($2, now(), 1, now(), now())
  ON CONFLICT (key) DO UPDATE SET counted_at = now(), count = view_receipts.count + 1, updated_at = now()
  WHERE view_receipts.counted_at < now() - ($3::int * interval '1 second') AND view_receipts.count < $4
  RETURNING 1
)
INSERT INTO post_stats (post_id, views, shares, updated_at, created_at)
SELECT $1, 1, 0, now(), now() FROM receipt
ON CONFLICT (post_id) DO UPDATE SET views = post_stats.views + 1, updated_at = now()
RETURNING views`

export type Viewer = { ip: string; userAgent: string | null }

/**
 * Anonymous viewer key for one article and UTC day: HMAC-SHA256 (server secret) of the day, IP and
 * user agent, plus the post id. Nothing reversible is stored and the key changes every day.
 */
export function viewerKey(postId: number, viewer: Viewer, now: Date = new Date()): string {
  const day = now.toISOString().slice(0, 10)
  const digest = createHmac('sha256', config.payloadSecret)
    .update(`view|${day}|${viewer.ip}|${viewer.userAgent ?? ''}`)
    .digest('base64url')
    .slice(0, 32)
  return `${day}:${postId}:${digest}`
}

/**
 * Records one qualified view (the client sends it only after the reader actually spent time on the
 * article, see components/ViewTracker.tsx). Returns whether it was counted: the same viewer counts
 * again after VIEW_COOLDOWN_SECONDS, up to VIEW_DAILY_CAP times a day.
 */
export async function recordView(postId: number, viewer: Viewer): Promise<boolean> {
  const sql = await getSql()
  const result = await sql.query<{ views: number }>(DEDUPED_VIEW_SQL, [
    postId,
    viewerKey(postId, viewer),
    VIEW_COOLDOWN_SECONDS,
    VIEW_DAILY_CAP,
  ])
  return result.rows.length > 0
}

export function recordShare(postId: number): Promise<number> {
  return increment(SHARE_SQL, 'shares', postId)
}
