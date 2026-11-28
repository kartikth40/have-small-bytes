/**
 * Comments (design section 8, Requirements 10.11, 10.12, 10.13, 10.15).
 *
 * Plain text, trimmed, 1 to COMMENT_MAX_LENGTH characters. Replies are one level deep: `parentId` must
 * be a top-level comment on the same post. Edit and delete are for the author only (403 otherwise).
 * Delete removes the comment, its replies and the notifications that reference any of them in one
 * transaction; on failure everything is rolled back and the caller gets 500 `deletion failed`.
 *
 * Server-only module.
 */
import 'server-only'

// `.js` extension kept consistent with lib/cal/revalidate.ts (Node ESM resolution).
import { revalidatePath, revalidateTag } from 'next/cache.js'

import { getPublishedPostRef, toCommentView } from '@/lib/cal/comments'
import { getFeatures } from '@/lib/cal/features'
import type { CommentView } from '@/lib/cal/types'
import { config } from '@/lib/config'
import { Forbidden, HttpError } from '@/server/http'

import { getPool, insertNotification, planNotification, withTransaction, type Queryable } from './notifications'

/**
 * Refreshes the article page and expires the `comments:<postId>` cache after a successful write.
 * Best effort: errors are logged and never fail the request.
 */
async function refreshArticle(postId: number): Promise<void> {
  try {
    const post = await getPublishedPostRef(postId)
    if (post) revalidatePath(`/post/${post.slug}`)
    revalidateTag(`comments:${postId}`, { expire: 0 })
  } catch (error) {
    console.error(`[comments] revalidation failed: ${error instanceof Error ? error.message : 'unknown error'}`)
  }
}

const MINE_SQL = 'SELECT id FROM comments WHERE post_id = $1 AND reader_id = $2 ORDER BY id ASC LIMIT 1000'

/** Ids of the Reader's own comments on one article. Private: never cache or expose it publicly. */
export async function listOwnCommentIds(readerId: number | string, postId: number): Promise<number[]> {
  const pool = await getPool()
  const result = await pool.query<{ id: number }>(MINE_SQL, [postId, readerId])
  return result.rows.map((row) => Number(row.id))
}

/** Trims and validates a comment body. Throws a 400 that names the limit. */
export function normaliseCommentBody(raw: string, max: number = config.commentMaxLength): string {
  const body = raw.trim()
  if (body.length === 0) throw new HttpError(400, 'comment must not be empty')
  if (body.length > max) throw new HttpError(400, `comment longer than ${max} characters`)
  return body
}

type ViewRow = Parameters<typeof toCommentView>[0]

const VIEW_BY_ID_SQL = `SELECT c.id, c.post_id, c.parent_id, c.body, c.created_at, c.edited_at, r.display_name, r.avatar_id
FROM comments c LEFT JOIN readers r ON r.id = c.reader_id WHERE c.id = $1`

async function readView(client: Queryable, id: number): Promise<CommentView> {
  const result = await client.query<ViewRow>(VIEW_BY_ID_SQL, [id])
  const row = result.rows[0]
  if (!row) throw new HttpError(404, 'not found')
  return toCommentView(row)
}

export type CreateCommentArgs = {
  readerId: number | string
  postId: number
  parentId?: number
  body: string
}

export async function createComment(args: CreateCommentArgs): Promise<CommentView> {
  const body = normaliseCommentBody(args.body)
  const post = await getPublishedPostRef(args.postId)
  if (!post) throw new HttpError(404, 'not found')

  const view = await withTransaction(async (client) => {
    let parentReaderId: number | null = null
    if (args.parentId !== undefined) {
      const parent = await client.query<{ post_id: number | null; parent_id: number | null; reader_id: number | null }>(
        'SELECT post_id, parent_id, reader_id FROM comments WHERE id = $1',
        [args.parentId],
      )
      const row = parent.rows[0]
      if (!row) throw new HttpError(400, 'the parent comment does not exist')
      if (row.parent_id !== null) throw new HttpError(400, 'replies are allowed on top-level comments only')
      if (row.post_id !== args.postId) throw new HttpError(400, 'the parent comment belongs to a different post')
      parentReaderId = row.reader_id
    }

    const inserted = await client.query<{ id: number }>(
      `INSERT INTO comments (post_id, reader_id, parent_id, body, updated_at, created_at)
       VALUES ($1, $2, $3, $4, now(), now()) RETURNING id`,
      [args.postId, args.readerId, args.parentId ?? null, body],
    )
    const id = inserted.rows[0]?.id
    if (id === undefined) throw new Error('comment insert returned no row')

    // A reply notifies the parent comment's Reader. A top-level comment notifies nobody (the author is
    // the Editor). Never when the actor is the recipient (10.13).
    if (args.parentId !== undefined) {
      const plan = planNotification({
        type: 'reply',
        actorId: args.readerId,
        recipientId: parentReaderId,
        postId: args.postId,
        commentId: id,
      })
      await insertNotification(client, plan, (await getFeatures()).notifications)
    }
    return readView(client, id)
  })
  await refreshArticle(args.postId)
  return view
}

async function requireOwned(client: Queryable, id: number, readerId: number | string): Promise<{ postId: number }> {
  const found = await client.query<{ reader_id: number | null; post_id: number }>(
    'SELECT reader_id, post_id FROM comments WHERE id = $1',
    [id],
  )
  const row = found.rows[0]
  if (!row) throw new HttpError(404, 'not found')
  if (row.reader_id === null || String(row.reader_id) !== String(readerId)) throw new Forbidden()
  return { postId: row.post_id }
}

export async function editComment(readerId: number | string, id: number, rawBody: string): Promise<CommentView> {
  const body = normaliseCommentBody(rawBody)
  const view = await withTransaction(async (client) => {
    await requireOwned(client, id, readerId)
    await client.query('UPDATE comments SET body = $1, edited_at = now(), updated_at = now() WHERE id = $2 AND reader_id = $3', [
      body,
      id,
      readerId,
    ])
    return readView(client, id)
  })
  await refreshArticle(Number(view.postId))
  return view
}

/** Deletes the comment, its replies and every notification that references them, atomically. */
export async function deleteComment(readerId: number | string, id: number): Promise<void> {
  let postId: number
  try {
    postId = await withTransaction(async (client) => {
      const owned = await requireOwned(client, id, readerId)
      const replies = await client.query<{ id: number }>('SELECT id FROM comments WHERE parent_id = $1', [id])
      const ids = [id, ...replies.rows.map((row) => row.id)]
      await client.query('DELETE FROM notifications WHERE comment_id = ANY($1::int[])', [ids])
      await client.query('DELETE FROM comments WHERE parent_id = $1', [id])
      await client.query('DELETE FROM comments WHERE id = $1 AND reader_id = $2', [id, readerId])
      return owned.postId
    })
  } catch (error) {
    if (error instanceof HttpError) throw error
    console.error(`[comments] delete failed: ${error instanceof Error ? error.message : 'unknown error'}`)
    throw new HttpError(500, 'deletion failed')
  }
  await refreshArticle(postId)
}
