/** Shared helpers for the reader forms. Browser-side only: it calls the public API routes with fetch. */

import { AVATAR_IDS, readerAvatarSrc } from '@/lib/placeholders'

export type FieldErrors = Record<string, string>

export type ApiResult<T = unknown> = {
  ok: boolean
  status: number
  data?: T
  /** Field-level messages from a 400 `{ errors: [{ field, reason }] }` body, keyed by field name. */
  fieldErrors: FieldErrors
  /** Form-level message for everything that is not a field error. */
  message?: string
}

export { AVATAR_IDS }

/**
 * Avatar image for a reader: the chosen built-in avatar, or a stable default picked from the name
 * when none (or an unknown id) is stored. Never null, so every reader shows a picture.
 */
export function avatarSrc(id: string | null | undefined, name?: string | null): string {
  return readerAvatarSrc(id, name)
}

export function rateLimitMessage(retryAfter: string | null): string {
  const seconds = retryAfter !== null && /^\d{1,7}$/.test(retryAfter) ? Number(retryAfter) : null
  if (seconds === null) return 'Too many attempts. Please wait a little and try again.'
  const wait = seconds >= 120 ? `${Math.ceil(seconds / 60)} minutes` : `${Math.max(1, seconds)} seconds`
  return `Too many attempts. Please try again in ${wait}.`
}

export function statusMessage(status: number): string {
  if (status === 401) return 'Your session has ended. Please sign in again.'
  if (status === 403) return 'This request was not allowed.'
  if (status === 404) return 'This feature is not available.'
  if (status === 400) return 'Please check the form and try again.'
  return 'Something went wrong. Please try again.'
}

/** Sends a JSON request to a same-origin API route and normalises the error shapes. */
export async function sendJson<T = unknown>(url: string, method: string, body?: unknown): Promise<ApiResult<T>> {
  let response: Response
  try {
    response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    return { ok: false, status: 0, fieldErrors: {}, message: 'Network error. Check your connection and try again.' }
  }

  let data: unknown
  try {
    data = response.status === 204 ? undefined : await response.json()
  } catch {
    data = undefined
  }

  if (response.ok) return { ok: true, status: response.status, data: data as T, fieldErrors: {} }

  if (response.status === 429) {
    return { ok: false, status: 429, fieldErrors: {}, message: rateLimitMessage(response.headers.get('Retry-After')) }
  }

  const fieldErrors: FieldErrors = {}
  let message: string | undefined
  if (response.status === 400 && data && typeof data === 'object') {
    const record = data as { errors?: unknown; error?: unknown }
    if (Array.isArray(record.errors)) {
      for (const entry of record.errors) {
        const { field, reason } = (entry ?? {}) as { field?: unknown; reason?: unknown }
        if (typeof reason !== 'string') continue
        if (typeof field === 'string' && field !== '') {
          if (!(field in fieldErrors)) fieldErrors[field] = reason
        } else {
          message = message ?? reason
        }
      }
    } else if (typeof record.error === 'string') {
      message = record.error
    }
  }
  if (!message && Object.keys(fieldErrors).length === 0) message = statusMessage(response.status)
  return { ok: false, status: response.status, fieldErrors, message }
}

/** Only same-site relative paths are accepted as a post-sign-in destination. */
export function safeCallback(value: string | string[] | undefined): string {
  const candidate = Array.isArray(value) ? value[0] : value
  if (typeof candidate === 'string' && candidate.startsWith('/') && !candidate.startsWith('//') && !candidate.includes('\\')) {
    return candidate
  }
  return '/'
}

/** Random profile picture for a new reader. Call at submit time, not during render. */
export function randomAvatarId(): string {
  return AVATAR_IDS[Math.floor(Math.random() * AVATAR_IDS.length)]
}

/** Short relative date such as "3 hours ago"; falls back to a plain date after a month. */
export function relativeDate(iso: string, now: number = Date.now()): string {
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return ''
  const seconds = Math.round((time - now) / 1000)
  const abs = Math.abs(seconds)
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  if (abs < 45) return rtf.format(0, 'second')
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), 'hour')
  if (abs < 86400 * 30) return rtf.format(Math.round(seconds / 86400), 'day')
  return new Date(time).toLocaleDateString('en', { dateStyle: 'medium' })
}

/** First letter of a display name, for the monogram shown where no avatar is available. */
export function initialOf(name: string | null | undefined): string {
  const first = (name ?? '').trim().charAt(0)
  return first ? first.toUpperCase() : '?'
}
