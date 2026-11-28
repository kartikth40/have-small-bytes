import { checkPolicy, getPolicy, type PolicyName } from '@/lib/rateLimit/policies'
import { handle, HttpError, type Limiter } from '@/server/http'
import { createComment, deleteComment, editComment } from '@/server/reader/comments'
import { getReaderSession } from '@/server/reader/session'
import { commentCreateSchema, commentDeleteSchema, commentEditSchema } from '@/server/schemas'

/** Names the exceeded limit in the 429 body (design section 8, Comments). */
const limiter: Limiter = async (name: PolicyName, subject: string) => {
  const result = await checkPolicy(name, subject)
  if (!result.ok && name === 'comment') {
    throw new HttpError(429, `more than ${getPolicy('comment').limit} comments per minute`, {
      'Retry-After': String(result.retryAfterSeconds),
    })
  }
  return result
}

const base = { feature: 'comments', requireSession: true, getSession: getReaderSession } as const

function readerIdOf(session: { readerId: number | string } | null): number | string {
  // `requireSession` guarantees a session; this only narrows the type.
  if (!session) throw new Error('session missing')
  return session.readerId
}

/** POST /api/comments `{ postId, parentId?, body }`. */
export const POST = handle(
  { ...base, schema: commentCreateSchema, policies: [{ policy: 'comment', subject: 'session' }], limiter },
  async ({ session, input }) => ({
    status: 201,
    body: await createComment({
      readerId: readerIdOf(session),
      postId: input.postId,
      parentId: input.parentId,
      body: input.body,
    }),
  }),
)

/** PATCH /api/comments `{ id, body }`: own comment only. */
export const PATCH = handle({ ...base, schema: commentEditSchema }, async ({ session, input }) => ({
  body: await editComment(readerIdOf(session), input.id, input.body),
}))

/**
 * DELETE /api/comments `{ id }`: own comment. Returns `{ deleted: 'soft' | 'hard', parentRemoved? }`;
 * a top-level comment with replies is kept as "deleted" and its replies stay.
 */
export const DELETE = handle({ ...base, schema: commentDeleteSchema }, async ({ session, input }) => ({
  body: await deleteComment(readerIdOf(session), input.id),
}))
