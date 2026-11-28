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

import { getPublishedPostRef } from '@/lib/cal/comments'
import { getSql } from '@/lib/cal/sql'
import { HttpError } from '@/server/http'

export const VIEW_SQL = `INSERT INTO post_stats (post_id, views, shares, updated_at, created_at)
VALUES ($1, 1, 0, now(), now())
ON CONFLICT (post_id) DO UPDATE SET views = post_stats.views + 1, updated_at = now()
RETURNING views`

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

export function recordView(postId: number): Promise<number> {
  return increment(VIEW_SQL, 'views', postId)
}

export function recordShare(postId: number): Promise<number> {
  return increment(SHARE_SQL, 'shares', postId)
}
