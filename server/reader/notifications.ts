/**
 * Notifications (design section 8, Requirements 10.13, 10.14, 10.17).
 *
 * - `planNotification` is pure: a notification exists only when there is a recipient and the actor
 *   is not that recipient.
 * - The deep link is never stored. `buildDeepLink` computes `/post/<slug>#comment-<id>` on read, so a
 *   slug rename does not break links.
 * - Reads and writes use parameterised SQL on the Payload pool, so the same transaction can cover the
 *   like or comment and its notification.
 *
 * Also exports the small pool helpers shared by likes and comments.
 * Server-only module.
 */
import 'server-only'

import config from '@payload-config'
import { getPayload } from 'payload'

import { Forbidden, HttpError } from '@/server/http'

export type QueryResult<R> = { rows: R[]; rowCount: number | null }

export type Queryable = {
  query: <R extends object = Record<string, unknown>>(text: string, values?: unknown[]) => Promise<QueryResult<R>>
}

type PooledClient = Queryable & { release: (error?: boolean | Error) => void }
type Pool = Queryable & { connect: () => Promise<PooledClient> }

/** The node-postgres pool of the Payload Postgres adapter. */
export async function getPool(): Promise<Queryable & Pick<Pool, 'connect'>> {
  const payload = await getPayload({ config })
  return (payload.db as unknown as { pool: Pool }).pool
}

/** Runs `fn` in one database transaction on a dedicated connection. Rolls back and rethrows on error. */
export async function withTransaction<T>(fn: (client: Queryable) => Promise<T>): Promise<T> {
  const pool = await getPool()
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch {
      // The original error is the one worth reporting.
    }
    throw error
  } finally {
    client.release()
  }
}

export type NotificationType = 'like' | 'comment' | 'reply'

export type NotificationPlan = {
  type: NotificationType
  recipientId: number
  actorId: number
  postId: number
  commentId: number | null
}

export type PlanInput = {
  type: NotificationType
  actorId: number | string
  /** Null or undefined when nobody should be notified (for example, a like on an article by the Editor). */
  recipientId: number | string | null | undefined
  postId: number
  commentId?: number | null
}

/** Pure rule (10.13): no recipient, or recipient equal to the actor, means no notification. */
export function planNotification(input: PlanInput): NotificationPlan | null {
  if (input.recipientId === null || input.recipientId === undefined) return null
  if (String(input.recipientId) === String(input.actorId)) return null
  return {
    type: input.type,
    recipientId: Number(input.recipientId),
    actorId: Number(input.actorId),
    postId: input.postId,
    commentId: input.commentId ?? null,
  }
}

const INSERT_NOTIFICATION_SQL = `INSERT INTO notifications
  (recipient_id, actor_id, type, post_id, comment_id, read, updated_at, created_at)
VALUES ($1, $2, $3::enum_notifications_type, $4, $5, false, now(), now())
RETURNING id`

/** Writes a planned notification on the caller's connection. No-op when the plan is null or the feature is off. */
export async function insertNotification(client: Queryable, plan: NotificationPlan | null, enabled: boolean): Promise<void> {
  if (!plan || !enabled) return
  await client.query(INSERT_NOTIFICATION_SQL, [plan.recipientId, plan.actorId, plan.type, plan.postId, plan.commentId])
}

/** `/post/<slug>#comment-<id>`; the fragment is omitted when there is no comment (likes). Null without a slug. */
export function buildDeepLink(slug: string | null | undefined, commentId: number | string | null | undefined): string | null {
  if (!slug) return null
  const base = `/post/${encodeURIComponent(slug)}`
  return commentId === null || commentId === undefined ? base : `${base}#comment-${commentId}`
}

export type NotificationView = {
  id: string
  type: NotificationType
  read: boolean
  createdAt: string
  actor: { displayName: string; avatarId: string | null } | null
  postTitle: string | null
  deepLink: string | null
}

export type NotificationPage = {
  items: NotificationView[]
  page: number
  totalPages: number
  totalDocs: number
  unreadCount: number
}

export const NOTIFICATIONS_PAGE_SIZE = 20

type ListRow = {
  id: number
  type: NotificationType
  read: boolean | null
  created_at: Date | string
  comment_id: number | null
  slug: string | null
  title: string | null
  display_name: string | null
  avatar_id: string | null
}

const COUNT_SQL = `SELECT count(*)::int AS total, (count(*) FILTER (WHERE read IS NOT TRUE))::int AS unread
FROM notifications WHERE recipient_id = $1`

const LIST_SQL = `SELECT n.id, n.type, n.read, n.created_at, n.comment_id, p.slug, p.title, r.display_name, r.avatar_id
FROM notifications n
LEFT JOIN posts p ON p.id = n.post_id
LEFT JOIN readers r ON r.id = n.actor_id
WHERE n.recipient_id = $1
ORDER BY n.created_at DESC, n.id DESC
LIMIT $2 OFFSET $3`

/** Newest first, 20 per page, own notifications only. */
export async function listNotifications(readerId: number | string, page = 1): Promise<NotificationPage> {
  const pool = await getPool()
  const safePage = Number.isInteger(page) && page >= 1 ? page : 1
  const counts = await pool.query<{ total: number; unread: number }>(COUNT_SQL, [readerId])
  const totalDocs = counts.rows[0]?.total ?? 0
  const unreadCount = counts.rows[0]?.unread ?? 0
  const rows = await pool.query<ListRow>(LIST_SQL, [readerId, NOTIFICATIONS_PAGE_SIZE, (safePage - 1) * NOTIFICATIONS_PAGE_SIZE])
  const items = rows.rows.map(
    (row): NotificationView => ({
      id: String(row.id),
      type: row.type,
      read: row.read === true,
      createdAt: new Date(row.created_at).toISOString(),
      actor: row.display_name === null ? null : { displayName: row.display_name, avatarId: row.avatar_id },
      postTitle: row.title,
      deepLink: buildDeepLink(row.slug, row.comment_id),
    }),
  )
  return { items, page: safePage, totalPages: Math.max(1, Math.ceil(totalDocs / NOTIFICATIONS_PAGE_SIZE)), totalDocs, unreadCount }
}

/** Marks the listed notifications (own only) or all of the Reader's notifications as read. Returns the rows changed. */
export async function markNotificationsRead(
  readerId: number | string,
  target: { ids: number[] } | { all: true },
): Promise<number> {
  const pool = await getPool()
  if ('ids' in target) {
    const result = await pool.query(
      `UPDATE notifications SET read = true, updated_at = now()
       WHERE recipient_id = $1 AND id = ANY($2::int[]) AND read IS NOT TRUE`,
      [readerId, target.ids],
    )
    return result.rowCount ?? 0
  }
  const result = await pool.query(
    `UPDATE notifications SET read = true, updated_at = now() WHERE recipient_id = $1 AND read IS NOT TRUE`,
    [readerId],
  )
  return result.rowCount ?? 0
}

/** Deletes one of the Reader's own notifications. 404 when it does not exist, 403 when it belongs to someone else. */
export async function deleteNotification(readerId: number | string, id: number): Promise<void> {
  const pool = await getPool()
  const deleted = await pool.query('DELETE FROM notifications WHERE id = $1 AND recipient_id = $2 RETURNING id', [id, readerId])
  if ((deleted.rowCount ?? 0) > 0) return
  const existing = await pool.query('SELECT 1 FROM notifications WHERE id = $1', [id])
  if ((existing.rowCount ?? 0) > 0) throw new Forbidden()
  throw new HttpError(404, 'not found')
}
