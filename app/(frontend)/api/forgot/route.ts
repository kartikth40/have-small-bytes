import { handle, jsonResponse } from '@/server/http'
import { FORGOT_RESPONSE, requestPasswordReset } from '@/server/reader/forgot'
import { forgotSchema } from '@/server/schemas'

export const dynamic = 'force-dynamic'

/** POST { email } -> identical 202 for registered and unregistered addresses. */
export const POST = handle(
  {
    schema: forgotSchema,
    feature: 'readers',
    policies: [
      { policy: 'forgot', subject: 'ip' },
      { policy: 'forgot-account', subject: ({ input }) => input.email },
    ],
  },
  async ({ input }) => {
    await requestPasswordReset(input.email)
    return jsonResponse(FORGOT_RESPONSE, 202)
  },
)
