import config from '@payload-config'
import { NextResponse } from 'next/server'
import { getPayload } from 'payload'

import { sign } from '@/lib/auth/previewToken'
import { config as env } from '@/lib/config'

export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }

/** POST { postId } -> { url }. Editor session required (users collection). */
export async function POST(request: Request): Promise<Response> {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (!user || user.collection !== 'users') {
    return NextResponse.json({ error: 'Unauthorised' }, { status: 401, headers: NO_STORE })
  }

  let postId: unknown
  try {
    const body = (await request.json()) as { postId?: unknown }
    postId = body?.postId
  } catch {
    postId = undefined
  }
  if ((typeof postId !== 'string' && typeof postId !== 'number') || String(postId) === '') {
    return NextResponse.json({ error: 'postId is required' }, { status: 400, headers: NO_STORE })
  }

  const token = sign(String(postId))
  const url = new URL(`/draft/${token}`, env.siteUrl).toString()
  return NextResponse.json({ url }, { headers: NO_STORE })
}
