/** Client-side fetch helper for the reader write endpoints. Never imports server modules. */

import { failureMessage, request, type RequestOptions } from '@/lib/http/client'

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; message: string }

type ErrorBody = { error?: unknown; errors?: unknown }

function messageFor(status: number, body: ErrorBody | null, retryAfter: string | null): string {
  if ((status === 400 || status === 409) && body && Array.isArray(body.errors)) {
    const reasons = body.errors
      .map((e) => (e && typeof e === 'object' && 'reason' in e ? String((e as { reason: unknown }).reason) : ''))
      .filter((r) => r !== '')
    if (reasons.length > 0) return reasons.join('. ')
  }
  if (body && typeof body.error === 'string' && body.error !== '') {
    // Server messages are lower-case fragments ("the parent comment was deleted").
    const text = body.error.charAt(0).toUpperCase() + body.error.slice(1)
    if (status === 429 && retryAfter && /^\d+$/.test(retryAfter)) {
      return `${text}. Try again in ${retryAfter} seconds.`
    }
    return text
  }
  if (status === 401) return 'Sign in to continue.'
  if (status === 403) return 'You are not allowed to do that.'
  if (status === 429) return 'Too many requests. Try again shortly.'
  return 'Something went wrong. Try again.'
}

/** Comments, replies and likes. Built on the shared client (lib/http/client.ts): 15 s timeout, never throws. */
export async function apiRequest<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  url: string,
  payload?: unknown,
  options?: RequestOptions,
): Promise<ApiResult<T>> {
  const result = await request<T>(method, url, payload, options)
  if (result.failure) return { ok: false, status: 0, message: failureMessage(result.failure) }
  if (!result.ok) {
    const body = result.data && typeof result.data === 'object' ? (result.data as ErrorBody) : null
    return {
      ok: false,
      status: result.status,
      message: messageFor(result.status, body, result.headers?.get('Retry-After') ?? null),
    }
  }
  return { ok: true, data: result.data as T }
}

export function signInHref(): string {
  const here = typeof window === 'undefined' ? '/' : window.location.pathname
  return `/auth/signin?callbackUrl=${encodeURIComponent(here)}`
}
