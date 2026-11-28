import { checkPolicy, getPolicy, type PolicyName } from '@/lib/rateLimit/policies'
import { handle, HttpError, type Limiter } from '@/server/http'
import { getLikeState, toggleLike } from '@/server/reader/likes'
import { getReaderSession } from '@/server/reader/session'
import { likesQuerySchema, likeToggleSchema } from '@/server/schemas'

/** Names the exceeded limit in the 429 body, like the comments route. */
const limiter: Limiter = async (name: PolicyName, subject: string) => {
  const result = await checkPolicy(name, subject)
  if (!result.ok && name === 'like') {
    throw new HttpError(429, `more than ${getPolicy('like').limit} likes per minute`, {
      'Retry-After': String(result.retryAfterSeconds),
    })
  }
  return result
}

/** POST /api/likes `{ postId }`: toggles the Reader's like. Limited by the `like` policy (30 per minute per Reader). */
export const POST = handle(
  {
    feature: 'likes',
    requireSession: true,
    getSession: getReaderSession,
    schema: likeToggleSchema,
    policies: [{ policy: 'like', subject: 'session' }],
    limiter,
  },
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
