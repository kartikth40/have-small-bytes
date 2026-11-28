import { config } from '@/lib/config'
import { DEFAULT_BOT_PATTERNS, isBot } from '@/lib/isBot'
import { recordView, requirePublishedPost } from '@/server/counters'
import { handle } from '@/server/http'
import { viewSchema } from '@/server/schemas'

const countView = handle(
  { schema: viewSchema, policies: [{ policy: 'views', subject: 'ip' }] },
  async ({ input }) => {
    await requirePublishedPost(input.postId)
    await recordView(input.postId)
    return { status: 204 }
  },
)

/** POST /api/views `{ postId }`. Bots get 204 without a write (12.7); the IP policy returns 429 (12.8). */
export async function POST(request: Request): Promise<Response> {
  const patterns = config.botUaPatterns.length > 0 ? config.botUaPatterns : DEFAULT_BOT_PATTERNS
  if (isBot(request.headers.get('user-agent'), patterns)) return new Response(null, { status: 204 })
  return countView(request)
}
