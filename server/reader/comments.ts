/**
 * Comments (design section 8, Requirements 10.11, 10.12, 10.13, 10.15).
 *
 * Plain text, trimmed, 1 to COMMENT_MAX_LENGTH characters. Replies are one level deep: `parentId` must
 * be a live top-level comment on the same post. Edit and delete are for the author only (403 otherwise).
 *
 * Delete works like Reddit:
 * - a comment with no replies, and every reply, is removed for good (with its notifications);
 * - a top-level comment that still has replies is soft-deleted: body cleared, `deleted_at` set. It shows
 *   as "deleted" and its replies stay. It cannot be edited or replied to;
 * - when the last reply under a soft-deleted comment is removed, the soft-deleted comment goes too.
 *
 * Concurrency: the target row is locked with `SELECT … FOR UPDATE` inside the delete transaction, and a
 * new reply takes `FOR SHARE` on its parent. The two wait for each other for the few milliseconds the
 * transaction lasts, so a reply posted while its parent is being deleted either lands first (the parent
 * is then soft-deleted and the reply stays) or sees the deleted parent and gets a 400. Nothing is locked
 * from the reader's point of view.
 *
 * Server-only module.
 */
import 'server-only'

// `.js` extension kept consistent with lib/cal/revalidate.ts (Node ESM resolution).
import { revalidatePath, revalidateTag } from 'next/cache.js'

import { COMMENT_COLUMNS, getPublishedPostRef, toCommentView, type CommentRow } from '@/lib/cal/comments'
import { getFeatures } from '@/lib/cal/features'
import type { CommentView } from '@/lib/cal/types'
import { config } from '@/lib/config'
import { log } from '@/lib/log'
import { Forbidden, HttpError } from '@/server/http'

import { getPool, insertNotification, planNotification, withTransaction, type Queryable } from './notifications'

/** Postgres foreign_key_violation. */
const FK_VIOLATION = '23503'

const PARENT_GONE = 'the parent comment was deleted'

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
    log.error('comments', 'revalidation failed', error, { post: postId })
  }
}

const MINE_SQL =
  'SELECT id FROM comments WHERE post_id = $1 AND reader_id = $2 AND deleted_at IS NULL ORDER BY id ASC LIMIT 1000'

/** Ids of the Reader's own live comments on one article. Private: never cache or expose it publicly. */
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

const VIEW_BY_ID_SQL = `SELECT ${COMMENT_COLUMNS}
FROM comments c LEFT JOIN readers r ON r.id = c.reader_id WHERE c.id = $1`

async function readView(client: Queryable, id: number): Promise<CommentView> {
  const result = await client.query<CommentRow>(VIEW_BY_ID_SQL, [id])
  const row = result.rows[0]
  if (!row) throw new HttpError(404, 'not found')
  return toCommentView(row)
}

function isFkViolation(error: unknown): boolean {
  return error !== null && typeof error === 'object' && (error as { code?: unknown }).code === FK_VIOLATION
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

  let view: CommentView
  try {
    view = await withTransaction(async (client) => {
      let parentReaderId: number | null = null
      if (args.parentId !== undefined) {
        // FOR SHARE: a concurrent delete of the parent waits for this insert (and then sees the reply),
        // or this read waits for the delete (and then sees the parent gone or soft-deleted).
        const parent = await client.query<{
          post_id: number | null
          parent_id: number | null
          reader_id: number | null
          deleted_at: Date | string | null
        }>('SELECT post_id, parent_id, reader_id, deleted_at FROM comments WHERE id = $1 FOR SHARE', [args.parentId])
        const row = parent.rows[0]
        if (!row) throw new HttpError(400, 'the parent comment does not exist')
        if (row.deleted_at !== null) throw new HttpError(400, PARENT_GONE)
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
  } catch (error) {
    // Safety net: the parent row vanished between the check and the insert.
    if (args.parentId !== undefined && isFkViolation(error)) throw new HttpError(400, PARENT_GONE)
    throw error
  }
  log.info('comments', args.parentId === undefined ? 'comment posted' : 'reply posted', {
    comment: view.id,
    post: args.postId,
    parent: args.parentId,
    reader: args.readerId,
  })
  await refreshArticle(args.postId)
  return view
}

type OwnedRow = { postId: number; parentId: number | null; body: string }

/**
 * Locks the Reader's own live comment for the rest of the transaction. 404 when it does not exist or
 * is already soft-deleted, 403 when it belongs to someone else.
 */
async function requireOwned(client: Queryable, id: number, readerId: number | string): Promise<OwnedRow> {
  const found = await client.query<{
    reader_id: number | null
    post_id: number
    parent_id: number | null
    body: string
    deleted_at: Date | string | null
  }>('SELECT reader_id, post_id, parent_id, body, deleted_at FROM comments WHERE id = $1 FOR UPDATE', [id])
  const row = found.rows[0]
  if (!row || row.deleted_at !== null) throw new HttpError(404, 'not found')
  if (row.reader_id === null || String(row.reader_id) !== String(readerId)) throw new Forbidden()
  return { postId: row.post_id, parentId: row.parent_id, body: row.body }
}

export async function editComment(readerId: number | string, id: number, rawBody: string): Promise<CommentView> {
  const body = normaliseCommentBody(rawBody)
  let changed = false
  const view = await withTransaction(async (client) => {
    const owned = await requireOwned(client, id, readerId)
    // Unchanged text: no write, so the comment is not marked "edited".
    if (owned.body !== body) {
      changed = true
      await client.query('UPDATE comments SET body = $1, edited_at = now(), updated_at = now() WHERE id = $2', [body, id])
    }
    return readView(client, id)
  })
  if (changed) await refreshArticle(Number(view.postId))
  return view
}

export type DeleteCommentResult = {
  /** `soft`: kept as "deleted" because it has replies. `hard`: removed. */
  deleted: 'soft' | 'hard'
  /** Id of a soft-deleted parent that was removed because its last reply went with this delete. */
  parentRemoved?: string
}

async function hardDelete(client: Queryable, id: number): Promise<void> {
  await client.query('DELETE FROM notifications WHERE comment_id = $1', [id])
  await client.query('DELETE FROM comments WHERE id = $1', [id])
}

async function countReplies(client: Queryable, parentId: number): Promise<number> {
  const result = await client.query<{ n: string | number }>('SELECT count(*) AS n FROM comments WHERE parent_id = $1', [
    parentId,
  ])
  return Number(result.rows[0]?.n ?? 0)
}

/** Deletes the Reader's own comment as described in the module header, atomically. */
export async function deleteComment(readerId: number | string, id: number): Promise<DeleteCommentResult> {
  let postId = 0
  let result: DeleteCommentResult
  try {
    result = await withTransaction(async (client) => {
      const owned = await requireOwned(client, id, readerId)
      postId = owned.postId

      if (owned.parentId === null) {
        if ((await countReplies(client, id)) > 0) {
          await client.query('DELETE FROM notifications WHERE comment_id = $1', [id])
          await client.query(
            "UPDATE comments SET body = '', edited_at = NULL, deleted_at = now(), updated_at = now() WHERE id = $1",
            [id],
          )
          return { deleted: 'soft' as const }
        }
        await hardDelete(client, id)
        return { deleted: 'hard' as const }
      }

      // A reply: remove it, then the parent too if it is soft-deleted and now has no replies.
      await hardDelete(client, id)
      const parent = await client.query<{ deleted_at: Date | string | null }>(
        'SELECT deleted_at FROM comments WHERE id = $1 FOR UPDATE',
        [owned.parentId],
      )
      const parentRow = parent.rows[0]
      if (parentRow && parentRow.deleted_at !== null && (await countReplies(client, owned.parentId)) === 0) {
        await hardDelete(client, owned.parentId)
        return { deleted: 'hard' as const, parentRemoved: String(owned.parentId) }
      }
      return { deleted: 'hard' as const }
    })
  } catch (error) {
    if (error instanceof HttpError) throw error
    log.error('comments', 'delete failed', error, { comment: id, reader: readerId })
    throw new HttpError(500, 'deletion failed')
  }
  log.info('comments', 'comment deleted', { comment: id, post: postId, reader: readerId, mode: result.deleted, parent_removed: result.parentRemoved })
  await refreshArticle(postId)
  return result
}
