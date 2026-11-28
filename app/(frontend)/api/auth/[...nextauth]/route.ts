import NextAuth from 'next-auth'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

import { authOptions } from '@/lib/auth/authOptions'
import { getFeatures } from '@/lib/cal'
import { getClientIp } from '@/lib/rateLimit/clientIp'
import { checkPolicy } from '@/lib/rateLimit/policies'

export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ nextauth: string[] }> }

const handler = NextAuth(authOptions) as (request: NextRequest, context: RouteContext) => Promise<Response>

function isCredentialsCallback(request: Request): boolean {
  const { pathname } = new URL(request.url)
  return /\/callback\/credentials\/?$/.test(pathname)
}

export async function GET(request: NextRequest, context: RouteContext): Promise<Response> {
  if (!(await getFeatures()).readers) return NextResponse.json({ error: 'not found' }, { status: 404 })
  return handler(request, context)
}

/** Applies the `login` (IP) policy to the credentials callback before NextAuth sees the request. */
export async function POST(request: NextRequest, context: RouteContext): Promise<Response> {
  if (!(await getFeatures()).readers) return NextResponse.json({ error: 'not found' }, { status: 404 })

  if (isCredentialsCallback(request)) {
    const result = await checkPolicy('login', getClientIp(request.headers))
    if (!result.ok) {
      return NextResponse.json(
        { error: 'too many requests' },
        { status: 429, headers: { 'Retry-After': String(result.retryAfterSeconds) } },
      )
    }
  }
  return handler(request, context)
}
