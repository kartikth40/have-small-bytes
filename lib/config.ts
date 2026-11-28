import { readFileSync } from 'node:fs'
import path from 'node:path'

import { z } from 'zod'

/**
 * Validated environment configuration (design section 1).
 *
 * - `parseConfig(env)` is pure: it reads only the object it is given, never `process.env`.
 * - Error lines name the variable and the rule. They never contain the supplied value.
 * - `config` is parsed from `process.env` once, at import. `instrumentation.ts` imports it
 *   from `register()` (wired in task 3.10), so an invalid environment stops the process.
 * - Validation is skipped when `NEXT_PHASE === 'phase-production-build'`.
 */

export type EnvInput = Record<string, string | undefined>

const MAX_TTL_MINUTES = 15
const DEFAULT_MIN_FREE_DISK_BYTES = 2 * 1024 * 1024 * 1024

const MSG_REQUIRED = 'missing or empty'
const MSG_URL = 'missing or not an absolute http or https URL'
const MSG_MEDIA_BASE = 'missing, or not an absolute http or https URL or a path starting with /'
const MSG_BOOL = 'must be one of true, false, 1, 0'
const MSG_INT = 'must be a non-negative integer within the allowed range'

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

function isMediaBase(value: string): boolean {
  if (value.startsWith('/')) return !value.startsWith('//')
  return isHttpUrl(value)
}

const requiredString = z.string({ error: MSG_REQUIRED }).min(1, { error: MSG_REQUIRED })
const optionalString = z.string({ error: MSG_REQUIRED }).min(1, { error: MSG_REQUIRED }).optional()

const httpUrl = z.string({ error: MSG_URL }).refine(isHttpUrl, { error: MSG_URL })
const optionalHttpUrl = httpUrl.optional()

const flag = z
  .enum(['true', 'false', '1', '0'], { error: MSG_BOOL })
  .transform((v) => v === 'true' || v === '1')
  .optional()

const intString = (min: number, max: number) =>
  z
    .string({ error: MSG_INT })
    .regex(/^\d+$/, { error: MSG_INT })
    .transform(Number)
    .pipe(
      z
        .number({ error: MSG_INT })
        .min(min, { error: MSG_INT })
        .max(max, { error: MSG_INT }),
    )
    .optional()

function parseRateLimits(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    return parsed as Record<string, unknown>
  } catch {
    return null
  }
}

const rateLimitsJson = z
  .string({ error: 'must be a JSON object' })
  .refine((v) => parseRateLimits(v) !== null, { error: 'must be a JSON object' })
  .transform((v) => parseRateLimits(v) as Record<string, unknown>)
  .optional()

/** Schema over the raw string environment. Blank values are removed before parsing. */
export const envSchema = z
  .object({
    NODE_ENV: z.string().optional(),

    DATABASE_URI: requiredString,
    PAYLOAD_SECRET: requiredString,

    SITE_URL: httpUrl,
    MEDIA_DIR: requiredString,
    MEDIA_BASE_URL: z.string({ error: MSG_MEDIA_BASE }).refine(isMediaBase, { error: MSG_MEDIA_BASE }),
    MIN_FREE_DISK_BYTES: intString(0, Number.MAX_SAFE_INTEGER),

    CRON_SECRET: requiredString,
    PREVIEW_SECRET: requiredString,

    NEXTAUTH_SECRET: optionalString,
    NEXTAUTH_URL: optionalHttpUrl,

    OTP_SECRET: optionalString,
    OTP_TTL_MINUTES: intString(1, Number.MAX_SAFE_INTEGER),

    EMAIL_TRANSPORT: z.enum(['resend', 'console'], { error: 'must be resend or console' }).optional(),
    RESEND_API_KEY: optionalString,
    EMAIL_FROM: optionalString,

    FEATURE_READERS: flag,
    FEATURE_COMMENTS: flag,
    FEATURE_LIKES: flag,
    FEATURE_NOTIFICATIONS: flag,
    // Demo / showcase articles (Posts `demo` checkbox) are hidden on the public site unless true.
    SHOW_DEMO_POSTS: flag,

    COMMENT_MAX_LENGTH: intString(1, 100_000),
    COMMENTS_PER_MINUTE: intString(1, 10_000),
    LOGIN_MAX_ATTEMPTS: intString(1, 1_000),
    LOGIN_LOCK_MINUTES: intString(1, 100_000),

    RATE_LIMITS_JSON: rateLimitsJson,
    BOT_UA_PATTERNS: optionalString,

    NEXT_PUBLIC_GA_ID: optionalString,

    ALERT_EMAIL_TO: optionalString,
    BACKUP_UPLOAD_CMD: optionalString,
    BACKUP_PRUNE_CMD: optionalString,
    AGE_RECIPIENT: optionalString,
  })
  .superRefine((env, ctx) => {
    const need = (key: keyof typeof env, message = MSG_REQUIRED) => {
      if (env[key] === undefined) ctx.addIssue({ code: 'custom', path: [key], message })
    }

    const readers = env.FEATURE_READERS ?? true
    if (readers) {
      need('NEXTAUTH_SECRET', 'required when readers are enabled')
      need('NEXTAUTH_URL', 'required when readers are enabled')
      need('OTP_SECRET', 'required when readers are enabled')
      if (env.NEXTAUTH_URL !== undefined && isHttpUrl(env.NEXTAUTH_URL) && isHttpUrl(env.SITE_URL)) {
        if (new URL(env.NEXTAUTH_URL).origin !== new URL(env.SITE_URL).origin) {
          ctx.addIssue({ code: 'custom', path: ['NEXTAUTH_URL'], message: 'must have the same origin as SITE_URL' })
        }
      }
    }

    const production = env.NODE_ENV === 'production'
    const transport = env.EMAIL_TRANSPORT ?? (production ? 'resend' : 'console')
    if (transport === 'console' && production) {
      ctx.addIssue({ code: 'custom', path: ['EMAIL_TRANSPORT'], message: 'console is not allowed when NODE_ENV is production' })
    }
    if (transport === 'resend') {
      need('RESEND_API_KEY', 'required when EMAIL_TRANSPORT is resend')
      need('EMAIL_FROM', 'required when EMAIL_TRANSPORT is resend')
    }
  })
  .transform((env) => {
    const production = env.NODE_ENV === 'production'
    const readers = env.FEATURE_READERS ?? true
    const features = Object.freeze({
      readers,
      comments: readers && (env.FEATURE_COMMENTS ?? true),
      likes: readers && (env.FEATURE_LIKES ?? true),
      notifications: readers && (env.FEATURE_NOTIFICATIONS ?? true),
    })

    return {
      nodeEnv: env.NODE_ENV,
      databaseUri: env.DATABASE_URI,
      payloadSecret: env.PAYLOAD_SECRET,
      siteUrl: env.SITE_URL,
      mediaDir: env.MEDIA_DIR,
      mediaBaseUrl: env.MEDIA_BASE_URL,
      minFreeDiskBytes: env.MIN_FREE_DISK_BYTES ?? DEFAULT_MIN_FREE_DISK_BYTES,
      cronSecret: env.CRON_SECRET,
      previewSecret: env.PREVIEW_SECRET,
      nextAuthSecret: env.NEXTAUTH_SECRET,
      nextAuthUrl: env.NEXTAUTH_URL,
      otpSecret: env.OTP_SECRET,
      otpTtlMinutes: Math.min(env.OTP_TTL_MINUTES ?? MAX_TTL_MINUTES, MAX_TTL_MINUTES),
      emailTransport: (env.EMAIL_TRANSPORT ?? (production ? 'resend' : 'console')) as 'resend' | 'console',
      resendApiKey: env.RESEND_API_KEY,
      emailFrom: env.EMAIL_FROM,
      features,
      showDemoPosts: env.SHOW_DEMO_POSTS ?? false,
      commentMaxLength: env.COMMENT_MAX_LENGTH ?? 1000,
      commentsPerMinute: env.COMMENTS_PER_MINUTE ?? 5,
      loginMaxAttempts: env.LOGIN_MAX_ATTEMPTS ?? 5,
      loginLockMinutes: env.LOGIN_LOCK_MINUTES ?? 15,
      rateLimits: Object.freeze(env.RATE_LIMITS_JSON ?? {}) as Readonly<Record<string, unknown>>,
      botUaPatterns: Object.freeze(
        (env.BOT_UA_PATTERNS ?? '')
          .split(',')
          .map((p) => p.trim().toLowerCase())
          .filter((p) => p.length > 0),
      ) as readonly string[],
      gaId: env.NEXT_PUBLIC_GA_ID,
      alertEmailTo: env.ALERT_EMAIL_TO,
      backupUploadCmd: env.BACKUP_UPLOAD_CMD,
      backupPruneCmd: env.BACKUP_PRUNE_CMD,
      ageRecipient: env.AGE_RECIPIENT,
    }
  })

export type Config = Readonly<z.output<typeof envSchema>>

export type ParseResult =
  | { success: true; config: Config }
  | { success: false; errors: string[] }

/** Removes keys whose value is undefined or blank, so `NAME=` in `.env` counts as unset. */
function dropBlank(env: EnvInput): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(env)) {
    if (typeof value === 'string' && value.trim() !== '') out[key] = value
  }
  return out
}

/**
 * Pure parse of an env-like object. Each error is `NAME: rule`. The supplied value is never
 * included, because only the issue path and the fixed messages above are used.
 */
export function parseConfig(env: EnvInput): ParseResult {
  const result = envSchema.safeParse(dropBlank(env))
  if (result.success) return { success: true, config: Object.freeze(result.data) }
  const errors = result.error.issues.map((issue) => {
    const name = issue.path.length > 0 ? String(issue.path[0]) : 'environment'
    return `${name}: ${issue.message}`
  })
  return { success: false, errors }
}

export class ConfigError extends Error {
  readonly errors: readonly string[]
  constructor(errors: string[]) {
    super(`Invalid environment configuration:\n${errors.join('\n')}`)
    this.name = 'ConfigError'
    this.errors = errors
  }
}

/** Parses the env object and throws `ConfigError` (names and rules only) when invalid. */
export function loadConfig(env: EnvInput): Config {
  const result = parseConfig(env)
  if (!result.success) throw new ConfigError(result.errors)
  return result.config
}

/** Inert values used only while `next build` runs without secrets. */
function buildPhaseConfig(): Config {
  return Object.freeze({
    nodeEnv: process.env.NODE_ENV,
    databaseUri: '',
    payloadSecret: '',
    siteUrl: process.env.SITE_URL || 'http://localhost:3000',
    mediaDir: process.env.MEDIA_DIR || '',
    mediaBaseUrl: process.env.MEDIA_BASE_URL || '/media',
    minFreeDiskBytes: DEFAULT_MIN_FREE_DISK_BYTES,
    cronSecret: '',
    previewSecret: '',
    nextAuthSecret: undefined,
    nextAuthUrl: undefined,
    otpSecret: undefined,
    otpTtlMinutes: MAX_TTL_MINUTES,
    emailTransport: 'console',
    resendApiKey: undefined,
    emailFrom: undefined,
    features: Object.freeze({ readers: false, comments: false, likes: false, notifications: false }),
    showDemoPosts: false,
    commentMaxLength: 1000,
    commentsPerMinute: 5,
    loginMaxAttempts: 5,
    loginLockMinutes: 15,
    rateLimits: Object.freeze({}),
    botUaPatterns: Object.freeze([]) as readonly string[],
    gaId: undefined,
    alertEmailTo: undefined,
    backupUploadCmd: undefined,
    backupPruneCmd: undefined,
    ageRecipient: undefined,
  })
}

/** Keys `flags.env` may set. Anything else in that file is ignored, so it can never carry secrets. */
export const FLAG_KEYS = [
  'FEATURE_READERS',
  'FEATURE_COMMENTS',
  'FEATURE_LIKES',
  'FEATURE_NOTIFICATIONS',
  'SHOW_DEMO_POSTS',
] as const

/**
 * Reads the committed, non-secret `flags.env` (FLAGS_FILE, default `<cwd>/flags.env`).
 * Missing file: no flags. Only FLAG_KEYS are taken; quotes and inline comments are stripped.
 */
export function readFlagsFile(file = process.env.FLAGS_FILE || path.resolve(process.cwd(), 'flags.env')): Record<string, string> {
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    return {}
  }
  const allowed = new Set<string>(FLAG_KEYS)
  const out: Record<string, string> = {}
  for (const raw of text.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)$/.exec(raw)
    if (!m || !allowed.has(m[1]!)) continue
    let value = m[2]!.replace(/\s+#.*$/, '').trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    out[m[1]!] = value
  }
  return out
}

function loadFromProcessEnv(): Config {
  if (process.env.NEXT_PHASE === 'phase-production-build') return buildPhaseConfig()
  // flags.env gives the defaults; a value in the real environment (.env, .env.local) wins.
  const result = parseConfig({ ...readFlagsFile(), ...process.env })
  if (!result.success) {
    for (const line of result.errors) console.error(`[config] ${line}`)
    throw new ConfigError(result.errors)
  }
  return result.config
}

export const config: Config = loadFromProcessEnv()
