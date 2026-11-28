/**
 * Likes (design section 8, Requirements 10.10, 10.13).
 *
 * Toggle: `DELETE ... RETURNING id`; when nothing was deleted, `INSERT ... ON CONFLICT DO NOTHING
 * RETURNING id`. The unique index `(post_id, reader_id)` keeps one like per Reader and article under
 * concurrent toggles. A notification is considered only when the insert returned a row.
 *
 * Server-only module.
 */
import 'server-only'

import { getPublishedPostRef } from '@/lib/cal/comments'
import { getFeatures } from '@/lib/cal/features'
import { HttpError } from '@/server/http'

import { getPool, insertNotification, planNotification, withTransaction } from './notifications'

export type LikeState = { liked: boolean; count: number }

const DELETE_SQL = 'DELETE FROM post_likes WHERE reader_id = $1 AND post_id = $2 RETURNING id'
const INSERT_SQL = `INSERT INTO post_likes (post_id, reader_id, updated_at, created_at)
VALUES ($1, $2, now(), now())
ON CONFLICT (post_id, reader_id) DO NOTHING
RETURNING id`
const COUNT_SQL = 'SELECT count(*)::int AS count FROM post_likes WHERE post_id = $1'

export async function toggleLike(readerId: number | string, postId: number): Promise<LikeState> {
  const post = await getPublishedPostRef(postId)
  if (!post) throw new HttpError(404, 'not found')

  return withTransaction(async (client) => {
    const deleted = await client.query(DELETE_SQL, [readerId, postId])
    let liked: boolean
    if ((deleted.rowCount ?? 0) > 0) {
      liked = false
    } else {
      const inserted = await client.query(INSERT_SQL, [postId, readerId])
      liked = true
      if ((inserted.rowCount ?? 0) > 0) {
        // The article's author is the Editor, not a Reader, so a like has no recipient and the plan is
        // null. The call stays so the rule (10.13) applies if articles ever get Reader authors.
        const plan = planNotification({ type: 'like', actorId: readerId, recipientId: null, postId })
        await insertNotification(client, plan, (await getFeatures()).notifications)
      }
    }
    const count = await client.query<{ count: number }>(COUNT_SQL, [postId])
    return { liked, count: count.rows[0]?.count ?? 0 }
  })
}

const BATCH_SQL = `SELECT post_id, count(*)::int AS count, coalesce(bool_or(reader_id = $2), false) AS liked
FROM post_likes WHERE post_id = ANY($1::int[]) GROUP BY post_id`

/**
 * Like state of several articles in one query (post cards). Articles with no likes are returned
 * as `{ liked: false, count: 0 }`. Unpublished ids only ever read as counts, which are public anyway.
 */
export async function getLikeStates(
  postIds: number[],
  readerId: number | string | null,
): Promise<Record<string, LikeState>> {
  const out: Record<string, LikeState> = {}
  for (const id of postIds) out[String(id)] = { liked: false, count: 0 }
  if (postIds.length === 0) return out
  const pool = await getPool()
  const result = await pool.query<{ post_id: number; count: number; liked: boolean }>(BATCH_SQL, [postIds, readerId ?? -1])
  for (const row of result.rows) out[String(row.post_id)] = { liked: row.liked === true, count: Number(row.count) }
  return out
}

/** Like count and whether the given Reader (if any) likes the article. */
export async function getLikeState(postId: number, readerId: number | string | null): Promise<LikeState> {
  const pool = await getPool()
  const count = await pool.query<{ count: number }>(COUNT_SQL, [postId])
  let liked = false
  if (readerId !== null) {
    const own = await pool.query('SELECT 1 FROM post_likes WHERE post_id = $1 AND reader_id = $2', [postId, readerId])
    liked = (own.rowCount ?? 0) > 0
  }
  return { liked, count: count.rows[0]?.count ?? 0 }
}
