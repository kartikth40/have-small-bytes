/**
 * Request wrapper for reader route handlers (design section 8). Server-only module.
 *
 * Order of checks: Origin (state-changing methods) -> feature toggle (404) -> client IP and IP
 * policies (429) -> session (401) -> strict body parse (400) -> session/body policies (429) ->
 * handler. A rejected request never reaches the handler, so it changes no data.
 */
import 'server-only'

import { NextResponse } from 'next/server'
import type { z } from 'zod'

import { getFeatures } from '@/lib/cal'
import { config } from '@/lib/config'
import { log } from '@/lib/log'
import { getClientIp } from '@/lib/rateLimit/clientIp'
import { checkPolicy, type PolicyName } from '@/lib/rateLimit/policies'
import type { CheckResult } from '@/lib/rateLimit/window'

export type ReaderSession = { readerId: number | string }

export type FieldError = { field: string; reason: string }

/** Error a handler can throw to produce a specific JSON error response. */
export class HttpError extends Error {
  readonly status: number
  readonly headers?: Record<string, string>
  constructor(status: number, message: string, headers?: Record<string, string>) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.headers = headers
  }
}

/** An error tied to specific fields: the response carries `errors: [{ field, reason }]` as well. */
export class FieldHttpError extends HttpError {
  readonly fields: FieldError[]
  constructor(status: number, fields: FieldError[]) {
    super(status, fields[0]?.reason ?? 'invalid input')
    this.name = 'FieldHttpError'
    this.fields = fields
  }
}

/** The session is valid but the target record belongs to another Reader (11.5). Maps to 403. */
export class Forbidden extends HttpError {
  constructor(message = 'access denied') {
    super(403, message)
    this.name = 'Forbidden'
  }
}

export type FeatureName = keyof typeof config.features

export type PolicySubject<I> =
  | 'ip'
  | 'session'
  | ((ctx: { ip: string; session: ReaderSession | null; input: I }) => string | null | undefined)

export type PolicyRule<I> = { policy: PolicyName; subject: PolicySubject<I> }

export type Limiter = (name: PolicyName, subject: string) => Promise<CheckResult>

export type RouteConfig<S extends z.ZodType | undefined = undefined> = {
  /** Strict zod schema for the JSON body (non-GET) or the query string (GET, HEAD). */
  schema?: S
  /** Respond 401 when there is no valid session. */
  requireSession?: boolean
  /** Session lookup. Injectable because the NextAuth module is wired in a later task. */
  getSession?: (request: Request) => Promise<ReaderSession | null>
  /** Policies to apply. `'ip'` rules run before the session check, the others after parsing. */
  policies?: ReadonlyArray<PolicyRule<S extends z.ZodType ? z.output<S> : undefined>>
  /** Respond 404 when this feature toggle is off. */
  feature?: FeatureName
  /** Origin check for POST, PUT, PATCH and DELETE. Default true. */
  checkOrigin?: boolean
  /** Test seam. Defaults to `checkPolicy`. */
  limiter?: Limiter
  /** Test seam. Defaults to `config.siteUrl`. */
  siteUrl?: string
}

export type HandlerContext<S extends z.ZodType | undefined> = {
  request: Request
  ip: string
  session: ReaderSession | null
  /** Parsed and validated input (`undefined` when the route has no schema). */
  input: S extends z.ZodType ? z.output<S> : undefined
}

export type HandlerResult = Response | { status?: number; body?: unknown; headers?: Record<string, string> }

const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const MAX_BODY_CHARS = 64_000

export function jsonResponse(body: unknown, status = 200, headers?: Record<string, string>): Response {
  return NextResponse.json(body, { status, headers })
}

/** True when the Origin header is absent, or equals the origin of `siteUrl` (design section 9, CSRF). */
export function isOriginAllowed(headers: Headers, siteUrl: string): boolean {
  const origin = headers.get('origin')
  if (origin === null) return true
  try {
    return new URL(origin).origin === new URL(siteUrl).origin
  } catch {
    return false
  }
}

/** Turns zod issues into `{ field, reason }` entries, one per failing field or unknown key. */
export function formatIssues(error: z.ZodError): FieldError[] {
  const out: FieldError[] = []
  for (const issue of error.issues) {
    const base = issue.path.map(String)
    if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys) out.push({ field: [...base, key].join('.'), reason: 'unknown field' })
    } else {
      out.push({ field: base.join('.') || 'body', reason: issue.message })
    }
  }
  return out
}

function rateLimited(retryAfterSeconds: number): Response {
  return jsonResponse({ error: 'too many requests' }, 429, { 'Retry-After': String(retryAfterSeconds) })
}

function badRequest(errors: FieldError[]): Response {
  return jsonResponse({ errors }, 400)
}

async function readInput(request: Request): Promise<{ ok: true; value: unknown } | { ok: false; response: Response }> {
  if (request.method === 'GET' || request.method === 'HEAD') {
    return { ok: true, value: Object.fromEntries(new URL(request.url).searchParams) }
  }
  let text: string
  try {
    text = await request.text()
  } catch {
    return { ok: false, response: badRequest([{ field: 'body', reason: 'unreadable body' }]) }
  }
  if (text.length > MAX_BODY_CHARS) {
    return { ok: false, response: badRequest([{ field: 'body', reason: 'body too large' }]) }
  }
  if (text.trim() === '') return { ok: true, value: {} }
  try {
    return { ok: true, value: JSON.parse(text) as unknown }
  } catch {
    return { ok: false, response: badRequest([{ field: 'body', reason: 'invalid JSON' }]) }
  }
}

function toResponse(result: HandlerResult): Response {
  if (result instanceof Response) return result
  if (result.body === undefined) return new Response(null, { status: result.status ?? 204, headers: result.headers })
  return jsonResponse(result.body, result.status ?? 200, result.headers)
}

/**
 * Wraps `fn` into a Next.js route handler. `fn` receives the validated input and the session,
 * and returns a `Response` or `{ status, body, headers }`.
 */
export function handle<S extends z.ZodType | undefined = undefined>(
  routeConfig: RouteConfig<S>,
  fn: (ctx: HandlerContext<S>) => Promise<HandlerResult> | HandlerResult,
): (request: Request, routeContext?: unknown) => Promise<Response> {
  const limiter: Limiter = routeConfig.limiter ?? ((name, subject) => checkPolicy(name, subject))

  return async function routeHandler(request: Request): Promise<Response> {
    // Path only: query strings can hold search terms or usernames.
    const route = `${request.method} ${new URL(request.url).pathname}`
    try {
      // Live switches: flags.env / .env limit AND Site settings -> Features (lib/features.ts).
      if (routeConfig.feature && !(await getFeatures())[routeConfig.feature]) {
        return jsonResponse({ error: 'not found' }, 404)
      }

      const siteUrl = routeConfig.siteUrl ?? config.siteUrl
      if ((routeConfig.checkOrigin ?? true) && STATE_CHANGING.has(request.method)) {
        if (!isOriginAllowed(request.headers, siteUrl)) {
          log.warn('http', 'cross-site request blocked', { route, origin: request.headers.get('origin') })
          return jsonResponse({ error: 'access denied' }, 403)
        }
      }

      const ip = getClientIp(request.headers)
      const rules = routeConfig.policies ?? []

      for (const rule of rules) {
        if (rule.subject !== 'ip') continue
        const result = await limiter(rule.policy, ip)
        if (!result.ok) {
          log.warn('rate-limit', 'limit reached', { route, policy: rule.policy, ip })
          return rateLimited(result.retryAfterSeconds)
        }
      }

      let session: ReaderSession | null = null
      if (routeConfig.requireSession || rules.some((r) => r.subject === 'session')) {
        session = routeConfig.getSession ? await routeConfig.getSession(request) : null
      } else if (routeConfig.getSession) {
        session = await routeConfig.getSession(request)
      }
      if (routeConfig.requireSession && !session) {
        return jsonResponse({ error: 'authentication required' }, 401)
      }

      let input: unknown = undefined
      if (routeConfig.schema) {
        const read = await readInput(request)
        if (!read.ok) return read.response
        const parsed = routeConfig.schema.safeParse(read.value)
        if (!parsed.success) return badRequest(formatIssues(parsed.error))
        input = parsed.data
      }

      for (const rule of rules) {
        if (rule.subject === 'ip') continue
        let subject: string | null | undefined
        if (rule.subject === 'session') {
          subject = session ? String(session.readerId) : null
        } else {
          subject = rule.subject({ ip, session, input: input as never })
        }
        // Where no account identifier exists, only the per-IP policy applies (12.1).
        if (subject === null || subject === undefined || subject === '') continue
        const result = await limiter(rule.policy, subject)
        if (!result.ok) {
          // Account subjects are emails or reader ids: log the reader id only.
          log.warn('rate-limit', 'limit reached', { route, policy: rule.policy, ip, reader: session?.readerId })
          return rateLimited(result.retryAfterSeconds)
        }
      }

      const result = await fn({ request, ip, session, input: input as HandlerContext<S>['input'] })
      return toResponse(result)
    } catch (error) {
      if (error instanceof FieldHttpError) {
        return jsonResponse({ error: error.message, errors: error.fields }, error.status, error.headers)
      }
      if (error instanceof HttpError) {
        // Expected 4xx answers are not logged; a deliberate 5xx was already logged where it was thrown.
        return jsonResponse({ error: error.message }, error.status, error.headers)
      }
      // Logged with route and stack; the client only gets a generic message.
      log.error('http', 'unhandled error', error, { route })
      return jsonResponse({ error: 'internal error' }, 500)
    }
  }
}
