/**
 * Browser-side JSON client for the site's own API routes. Every client `fetch` goes through here so
 * that all requests share one timeout and one way of reporting network failures.
 *
 * - `request()` never throws. A request with no HTTP response comes back with `status: 0` and
 *   `failure` set to `timeout`, `network` or `aborted`.
 * - The timeout (15 s by default) covers the whole exchange, including reading the body.
 * - Typed shorthands: `getJson`, `postJson`, `patchJson`, `deleteJson`.
 *
 * Callers turn the result into their own shapes (components/comments/api.ts, components/reader/formUtils.ts).
 * No server imports: safe in client components.
 */

export const DEFAULT_TIMEOUT_MS = 15_000

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export type RequestOptions = {
  /** Milliseconds before the request is cancelled. Default 15 000. */
  timeoutMs?: number
  /** Caller cancellation, for example from an effect cleanup. */
  signal?: AbortSignal
  credentials?: RequestCredentials
  headers?: Record<string, string>
}

export type HttpFailure = 'timeout' | 'network' | 'aborted'

export type HttpResult<T = unknown> = {
  ok: boolean
  /** HTTP status, or 0 when no response arrived. */
  status: number
  /** Parsed JSON body; undefined for 204, an empty body or a body that is not JSON. */
  data: T | undefined
  headers: Headers | null
  failure?: HttpFailure
}

export const TIMEOUT_MESSAGE = 'The server took too long to respond. Please try again.'
export const NETWORK_MESSAGE = 'Network error. Check your connection and try again.'

/** User-facing text for a request that got no response. */
export function failureMessage(failure: HttpFailure): string {
  if (failure === 'timeout') return TIMEOUT_MESSAGE
  if (failure === 'aborted') return 'The request was cancelled.'
  return NETWORK_MESSAGE
}

async function readJson(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined
  const text = await response.text()
  if (text === '') return undefined
  try {
    return JSON.parse(text) as unknown
  } catch {
    return undefined
  }
}

export async function request<T = unknown>(
  method: HttpMethod,
  url: string,
  body?: unknown,
  options: RequestOptions = {},
): Promise<HttpResult<T>> {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  const onCallerAbort = () => controller.abort()
  if (options.signal?.aborted) controller.abort()
  else options.signal?.addEventListener('abort', onCallerAbort, { once: true })

  try {
    const response = await fetch(url, {
      method,
      credentials: options.credentials ?? 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...options.headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    })
    const data = (await readJson(response)) as T | undefined
    return { ok: response.ok, status: response.status, data, headers: response.headers }
  } catch {
    const failure: HttpFailure = timedOut ? 'timeout' : controller.signal.aborted ? 'aborted' : 'network'
    return { ok: false, status: 0, data: undefined, headers: null, failure }
  } finally {
    clearTimeout(timer)
    options.signal?.removeEventListener('abort', onCallerAbort)
  }
}

export const getJson = <T = unknown>(url: string, options?: RequestOptions) => request<T>('GET', url, undefined, options)

export const postJson = <T = unknown>(url: string, body?: unknown, options?: RequestOptions) =>
  request<T>('POST', url, body, options)

export const patchJson = <T = unknown>(url: string, body?: unknown, options?: RequestOptions) =>
  request<T>('PATCH', url, body, options)

export const deleteJson = <T = unknown>(url: string, body?: unknown, options?: RequestOptions) =>
  request<T>('DELETE', url, body, options)
