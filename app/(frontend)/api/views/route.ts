import { config } from '@/lib/config'
import { DEFAULT_BOT_PATTERNS, isBot } from '@/lib/isBot'
import { recordView, requirePublishedPost } from '@/server/counters'
import { handle } from '@/server/http'
import { viewSchema } from '@/server/schemas'

const countView = handle(
  { schema: viewSchema, policies: [{ policy: 'views', subject: 'ip' }] },
  async ({ request, ip, input }) => {
    await requirePublishedPost(input.postId)
    // Deduplicated per anonymous viewer (cooldown + daily cap, server/counters.ts). Always 204, so
    // the response does not reveal whether this view was counted.
    await recordView(input.postId, { ip, userAgent: request.headers.get('user-agent') })
    return { status: 204 }
  },
)

/** The Editor signed in to the admin (Payload session cookie): their own reading is not counted. */
function isEditorBrowser(request: Request): boolean {
  return /(?:^|;\s*)payload-token=/.test(request.headers.get('cookie') ?? '')
}

/**
 * POST /api/views `{ postId }`, sent by ViewTracker once the reader has actually read for a while.
 * Bots and the Editor get 204 without a write (12.7); the IP policy returns 429 (12.8).
 */
export async function POST(request: Request): Promise<Response> {
  const patterns = config.botUaPatterns.length > 0 ? config.botUaPatterns : DEFAULT_BOT_PATTERNS
  if (isBot(request.headers.get('user-agent'), patterns)) return new Response(null, { status: 204 })
  if (isEditorBrowser(request)) return new Response(null, { status: 204 })
  return countView(request)
}
