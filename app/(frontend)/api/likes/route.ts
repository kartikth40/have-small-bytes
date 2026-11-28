import { handle } from '@/server/http'
import { getLikeState, toggleLike } from '@/server/reader/likes'
import { getReaderSession } from '@/server/reader/session'
import { likesQuerySchema, likeToggleSchema } from '@/server/schemas'

/** POST /api/likes `{ postId }`: toggles the Reader's like. */
export const POST = handle(
  { feature: 'likes', requireSession: true, getSession: getReaderSession, schema: likeToggleSchema },
  async ({ session, input }) => {
    if (!session) throw new Error('session missing')
    return { body: await toggleLike(session.readerId, input.postId) }
  },
)

/** GET /api/likes?postId=n: count and whether the signed-in Reader (if any) likes the article. */
export const GET = handle(
  { feature: 'likes', getSession: getReaderSession, schema: likesQuerySchema },
  async ({ session, input }) => ({ body: await getLikeState(input.postId, session?.readerId ?? null) }),
)
