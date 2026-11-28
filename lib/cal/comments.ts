/**
 * Comment reads and the published-post lookup used by the reader write endpoints.
 *
 * `getComments` returns public author data only (displayName, avatarId; 10.16) and is cached under the
 * `comments:<postId>` tag, which the comment write endpoints expire. Raw SQL is used because `comments` read access is
 * Editor-only; the article must be published before anything is returned.
 *
 * Server-only module.
 */
import 'server-only'

import config from '@payload-config'
import { getPayload } from 'payload'

import { cached } from './cache'
import { getSql } from './sql'
import type { CommentView } from './types'

const POST_REF_REVALIDATE_SECONDS = 60
/** Short so profile renames and account deletions (which do not expire this tag) show within a minute. */
const COMMENTS_REVALIDATE_SECONDS = 60
const MAX_COMMENTS = 1000

export type PublishedPostRef = { id: number; slug: string }

/**
 * The published article with this id, or null (missing, draft, unpublished). Goes through the Local API
 * with `overrideAccess: false` and `draft: false` like every other CAL read, and is cached for 60 s.
 */
export async function getPublishedPostRef(postId: number): Promise<PublishedPostRef | null> {
  if (!Number.isInteger(postId) || postId < 1) return null
  const read = cached(
    ['cal', 'post-ref', String(postId)],
    ['posts', `post-ref:${postId}`],
    async (): Promise<PublishedPostRef | null> => {
      const payload = await getPayload({ config })
      const result = await payload.find({
        collection: 'posts',
        where: { id: { equals: postId } },
        limit: 1,
        pagination: false,
        depth: 0,
        draft: false,
        overrideAccess: false,
      })
      const doc = result.docs[0] as { id: number | string; slug?: string | null } | undefined
      if (!doc || !doc.slug) return null
      return { id: Number(doc.id), slug: doc.slug }
    },
    POST_REF_REVALIDATE_SECONDS,
  )
  return read()
}

export type CommentRow = {
  id: number
  post_id: number
  parent_id: number | null
  body: string
  created_at: Date | string
  edited_at: Date | string | null
  deleted_at: Date | string | null
  display_name: string | null
  avatar_id: string | null
  is_author: boolean | null
}

/** Shared column list for every comment read (the article list and the single-comment view). */
export const COMMENT_COLUMNS =
  'c.id, c.post_id, c.parent_id, c.body, c.created_at, c.edited_at, c.deleted_at, r.display_name, r.avatar_id, r.is_author'

const COMMENTS_SQL = `SELECT ${COMMENT_COLUMNS}
FROM comments c
LEFT JOIN readers r ON r.id = c.reader_id
WHERE c.post_id = $1
ORDER BY c.created_at ASC, c.id ASC
LIMIT ${MAX_COMMENTS}`

export function toCommentView(row: CommentRow): CommentView {
  const base = {
    id: String(row.id),
    postId: String(row.post_id),
    parentId: row.parent_id === null ? null : String(row.parent_id),
    createdAt: new Date(row.created_at).toISOString(),
  }
  // A soft-deleted comment never exposes its author or (already cleared) body.
  if (row.deleted_at !== null && row.deleted_at !== undefined) {
    return { ...base, body: '', editedAt: null, deleted: true, author: { displayName: 'Deleted', avatarId: null, isAuthor: false } }
  }
  return {
    ...base,
    body: row.body,
    editedAt: row.edited_at === null ? null : new Date(row.edited_at).toISOString(),
    deleted: false,
    author: { displayName: row.display_name ?? 'Deleted reader', avatarId: row.avatar_id, isAuthor: row.is_author === true },
  }
}

/** Comments of a published article, oldest first. Empty for an unknown or unpublished article. */
export async function getComments(postId: string): Promise<CommentView[]> {
  if (!/^[1-9]\d{0,9}$/.test(postId)) return []
  const id = Number(postId)
  if (!(await getPublishedPostRef(id))) return []
  // Cached per article and expired by `comments:<postId>` after a comment is created, edited or deleted.
  const read = cached(
    ['cal', 'comments', String(id)],
    ['comments', `comments:${id}`],
    async (): Promise<CommentView[]> => {
      const sql = await getSql()
      const result = await sql.query<CommentRow>(COMMENTS_SQL, [id])
      return result.rows.map(toCommentView)
    },
    COMMENTS_REVALIDATE_SECONDS,
  )
  return read()
}
