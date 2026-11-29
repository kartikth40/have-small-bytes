/**
 * One-line server logs: `LEVEL [scope] message key=value ...`. PM2 prefixes each line with a
 * timestamp (`time: true`) and sends `error` lines to the .err log, so `npm run logs:grep` and
 * `npm run logs:err` find them.
 *
 * Privacy: never pass emails, passwords, codes, tokens or comment text. Use `emailTag()` for an
 * address (8 hex characters of its SHA-256) and ids for everything else.
 *
 * Plain module with relative imports only, so the Payload CLI and lib/features.ts can use it.
 * `LOG_LEVEL=debug` enables `log.debug` (default: info).
 */
import { createHash } from 'node:crypto'

type Value = string | number | boolean | null | undefined
export type LogFields = Record<string, Value>

const DEBUG = process.env.LOG_LEVEL === 'debug'
const MAX_VALUE = 300
const STACK_FRAMES = 6

function format(value: Value): string {
  if (value === null || value === undefined) return '-'
  const text = String(value).replace(/[\r\n]+/g, ' ').slice(0, MAX_VALUE)
  return /[\s"=]/.test(text) || text === '' ? JSON.stringify(text) : text
}

function line(level: string, scope: string, message: string, fields?: LogFields): string {
  const parts = [`${level} [${scope}] ${message}`]
  if (fields) for (const [key, value] of Object.entries(fields)) if (value !== undefined) parts.push(`${key}=${format(value)}`)
  return parts.join(' ')
}

/** First 8 hex characters of SHA-256 of the lower-cased address: correlates lines, reveals nothing. */
export function emailTag(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0, 8)
}

/** `name: message` plus the first stack frames on following lines (errors only). */
export function describeError(error: unknown): { summary: string; stack: string | null } {
  if (error instanceof Error) {
    const cause = (error as { cause?: unknown }).cause
    const causeText = cause instanceof Error ? ` (cause: ${cause.name}: ${cause.message})` : ''
    const frames = (error.stack ?? '').split('\n').slice(1, 1 + STACK_FRAMES).map((f) => f.trim())
    return { summary: `${error.name}: ${error.message}${causeText}`, stack: frames.length ? frames.join('\n    ') : null }
  }
  return { summary: typeof error === 'string' ? error : 'non-error thrown', stack: null }
}

export const log = {
  debug(scope: string, message: string, fields?: LogFields): void {
    if (DEBUG) console.log(line('DEBUG', scope, message, fields))
  },
  info(scope: string, message: string, fields?: LogFields): void {
    console.log(line('INFO', scope, message, fields))
  },
  warn(scope: string, message: string, fields?: LogFields): void {
    console.warn(line('WARN', scope, message, fields))
  },
  /** `error` (optional) adds its name, message, cause and the first stack frames. */
  error(scope: string, message: string, error?: unknown, fields?: LogFields): void {
    if (error === undefined) {
      console.error(line('ERROR', scope, message, fields))
      return
    }
    const { summary, stack } = describeError(error)
    console.error(line('ERROR', scope, message, { ...fields, error: summary }) + (stack ? `\n    ${stack}` : ''))
  },
}
