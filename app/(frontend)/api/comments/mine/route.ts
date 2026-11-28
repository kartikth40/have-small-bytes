import { handle } from '@/server/http'
import { listOwnCommentIds } from '@/server/reader/comments'
import { getReaderSession } from '@/server/reader/session'
import { commentsMineQuerySchema } from '@/server/schemas'

/**
 * GET /api/comments/mine?postId=n: ids of the signed-in Reader's own comments on one article.
 * Per-viewer data, so it is never cached and never part of the public CommentView.
 */
export const GET = handle(
  { feature: 'comments', requireSession: true, getSession: getReaderSession, schema: commentsMineQuerySchema },
  async ({ session, input }) => {
    if (!session) throw new Error('session missing')
    return {
      body: { ids: await listOwnCommentIds(session.readerId, input.postId) },
      headers: { 'Cache-Control': 'private, no-store' },
    }
  },
)
