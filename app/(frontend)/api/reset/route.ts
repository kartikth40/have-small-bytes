import { handle, jsonResponse } from '@/server/http'
import { resetPassword } from '@/server/reader/reset'
import { resetSchema } from '@/server/schemas'

export const dynamic = 'force-dynamic'

/** POST { email, otp, newPassword } -> 200, or 400 with one message for every failure. */
export const POST = handle(
  {
    schema: resetSchema,
    feature: 'readers',
    policies: [
      { policy: 'reset', subject: 'ip' },
      { policy: 'reset-account', subject: ({ input }) => input.email },
    ],
  },
  async ({ input }) => {
    await resetPassword(input)
    return jsonResponse({ ok: true })
  },
)
