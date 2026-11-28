/** Client-side fetch helper for the reader write endpoints. Never imports server modules. */

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; message: string }

type ErrorBody = { error?: unknown; errors?: unknown }

function messageFor(status: number, body: ErrorBody | null, retryAfter: string | null): string {
  if (status === 400 && body && Array.isArray(body.errors)) {
    const reasons = body.errors
      .map((e) => (e && typeof e === 'object' && 'reason' in e ? String((e as { reason: unknown }).reason) : ''))
      .filter((r) => r !== '')
    if (reasons.length > 0) return reasons.join('. ')
  }
  if (body && typeof body.error === 'string' && body.error !== '') {
    if (status === 429 && retryAfter && /^\d+$/.test(retryAfter)) {
      return `${body.error}. Try again in ${retryAfter} seconds.`
    }
    return body.error
  }
  if (status === 401) return 'Sign in to continue.'
  if (status === 403) return 'You are not allowed to do that.'
  if (status === 429) return 'Too many requests. Try again shortly.'
  return 'Something went wrong. Try again.'
}

export async function apiRequest<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  url: string,
  payload?: unknown,
): Promise<ApiResult<T>> {
  try {
    const response = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: payload === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    })
    if (!response.ok) {
      let body: ErrorBody | null = null
      try {
        body = (await response.json()) as ErrorBody
      } catch {
        body = null
      }
      return { ok: false, status: response.status, message: messageFor(response.status, body, response.headers.get('Retry-After')) }
    }
    if (response.status === 204) return { ok: true, data: undefined as T }
    return { ok: true, data: (await response.json()) as T }
  } catch {
    return { ok: false, status: 0, message: 'Network error. Check your connection and try again.' }
  }
}

export function signInHref(): string {
  const here = typeof window === 'undefined' ? '/' : window.location.pathname
  return `/auth/signin?callbackUrl=${encodeURIComponent(here)}`
}
