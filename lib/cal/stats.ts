/**
 * Article counters (Requirements 6.18, 11.x). A missing `post_stats` row reads as 0.
 * Revalidated by time (60 s), not by each view (design, caching table).
 * Reads use fixed SQL with a bind parameter; nothing is written here.
 *
 * Server-only module.
 */
import 'server-only'

import { cached } from './cache'
import { getSql } from './sql'
import type { PostStatsView } from './types'

const STATS_REVALIDATE_SECONDS = 60

const ZERO: PostStatsView = { views: 0, shares: 0, likes: 0 }

const STATS_SQL = `SELECT
  COALESCE((SELECT s.views FROM post_stats s WHERE s.post_id = $1), 0)::int AS views,
  COALESCE((SELECT s.shares FROM post_stats s WHERE s.post_id = $1), 0)::int AS shares,
  (SELECT count(*) FROM post_likes l WHERE l.post_id = $1)::int AS likes`

export async function getPostStats(postId: string): Promise<PostStatsView> {
  if (!/^[1-9]\d{0,9}$/.test(postId)) return { ...ZERO }
  const read = cached(
    ['cal', 'stats', postId],
    [`stats:${postId}`, `likes:${postId}`],
    async (): Promise<PostStatsView> => {
      const sql = await getSql()
      const result = await sql.query<PostStatsView>(STATS_SQL, [Number(postId)])
      const row = result.rows[0]
      return row ? { views: row.views, shares: row.shares, likes: row.likes } : { ...ZERO }
    },
    STATS_REVALIDATE_SECONDS,
  )
  return read()
}
