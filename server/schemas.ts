/**
 * Strict zod schemas for every reader write endpoint (11.9, 11.10). Unknown fields are rejected.
 * Server-only module.
 */
import 'server-only'

import { z } from 'zod'

import { config } from '@/lib/config'
import {
  cleanBio,
  cleanLine,
  normaliseHandle,
  normaliseWebsite,
  PROFILE_LIMITS,
  SOCIAL_PLATFORMS,
  type SocialKey,
  type SocialPlatform,
} from '@/lib/readerProfile'

export const AVATAR_IDS = Array.from({ length: 12 }, (_, i) => `avatar-${String(i + 1).padStart(2, '0')}`) as [
  string,
  ...string[],
]

const avatarId = z.enum(AVATAR_IDS, { error: 'must be one of the fixed avatars' })

/** Database id: a positive integer, or a string of 1 to 15 digits (query strings), normalised to a number. */
const id = z
  .union([z.number().int().positive(), z.string().regex(/^\d{1,15}$/, { error: 'must be a positive integer id' })])
  .transform((value) => Number(value))
  .pipe(z.number().int().positive({ error: 'must be a positive integer id' }))

const email = z
  .string({ error: 'must be a string' })
  .trim()
  .toLowerCase()
  .max(254, { error: 'must be at most 254 characters' })
  .pipe(z.email({ error: 'must be a valid email address' }))

const newPassword = z
  .string({ error: 'must be a string' })
  .min(8, { error: 'must be at least 8 characters' })
  .max(72, { error: 'must be at most 72 characters' })
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, { error: 'must be at most 72 bytes' })

const displayName = z
  .string({ error: 'must be a string' })
  .trim()
  .min(2, { error: 'must be at least 2 characters' })
  .max(50, { error: 'must be at most 50 characters' })

const otp = z.string({ error: 'must be a string' }).regex(/^\d{6}$/, { error: 'must be 6 digits' })

function commentBody(max: number) {
  return z
    .string({ error: 'must be a string' })
    .trim()
    .min(1, { error: 'must not be empty' })
    .max(max, { error: `comment longer than ${max} characters` })
}

/** Built from config at import so the limit message names the configured maximum. */
const body = commentBody(config.commentMaxLength)

/** POST /api/user */
export const signUpSchema = z.strictObject({ email, password: newPassword, displayName, avatarId })

/** POST /api/login and the NextAuth credentials call. Length rules are not revealed here. */
export const signInSchema = z.strictObject({
  email,
  password: z.string({ error: 'must be a string' }).min(1, { error: 'must not be empty' }).max(72, {
    error: 'must be at most 72 characters',
  }),
})

/** POST /api/forgot */
export const forgotSchema = z.strictObject({ email })

/** POST /api/reset */
export const resetSchema = z.strictObject({ email, otp, newPassword })

/** Optional single-line text; an empty value clears the field (null). */
function profileLine(max: number) {
  return z
    .string({ error: 'must be a string' })
    .max(max * 4, { error: `must be at most ${max} characters` })
    .transform(cleanLine)
    .pipe(z.string().max(max, { error: `must be at most ${max} characters` }))
    .transform((value) => (value === '' ? null : value))
    .optional()
}

const bio = z
  .string({ error: 'must be a string' })
  .max(PROFILE_LIMITS.bio * 4, { error: `must be at most ${PROFILE_LIMITS.bio} characters` })
  .transform(cleanBio)
  .pipe(
    z
      .string()
      .max(PROFILE_LIMITS.bio, { error: `must be at most ${PROFILE_LIMITS.bio} characters` })
      .refine((value) => value.split('\n').length <= PROFILE_LIMITS.bioLines, {
        error: `must be at most ${PROFILE_LIMITS.bioLines} lines`,
      }),
  )
  .transform((value) => (value === '' ? null : value))
  .optional()

const website = z
  .string({ error: 'must be a string' })
  .max(PROFILE_LIMITS.website + 8, { error: `must be at most ${PROFILE_LIMITS.website} characters` })
  .transform((value, ctx) => {
    if (value.trim() === '') return null
    const url = normaliseWebsite(value)
    if (!url) {
      ctx.addIssue({ code: 'custom', message: 'must be an https:// address, for example https://example.com' })
      return z.NEVER
    }
    return url
  })
  .optional()

function handle(platform: SocialPlatform) {
  return z
    .string({ error: 'must be a string' })
    .max(300, { error: 'is too long' })
    .transform((value, ctx) => {
      const h = normaliseHandle(platform.key, value)
      if (h === '') return null
      if (!platform.pattern.test(h)) {
        ctx.addIssue({ code: 'custom', message: `${platform.label}: ${platform.rule}` })
        return z.NEVER
      }
      return h
    })
    .optional()
}

const social = z
  .strictObject(Object.fromEntries(SOCIAL_PLATFORMS.map((p) => [p.key, handle(p)])) as Record<
    SocialKey,
    ReturnType<typeof handle>
  >)
  .optional()

const PROFILE_KEYS = ['displayName', 'avatarId', 'bio', 'location', 'pronouns', 'website', 'social', 'showEmail'] as const

/** PATCH /api/user: any subset of the profile; empty text clears a field. */
export const profileUpdateSchema = z
  .strictObject({
    displayName: displayName.optional(),
    avatarId: avatarId.optional(),
    bio,
    location: profileLine(PROFILE_LIMITS.location),
    pronouns: profileLine(PROFILE_LIMITS.pronouns),
    website,
    social,
    showEmail: z.boolean({ error: 'must be true or false' }).optional(),
  })
  .refine((value) => PROFILE_KEYS.some((key) => value[key] !== undefined), {
    error: 'provide at least one profile field',
  })

/** GET /api/user?username=… (live availability check). Length only; the rules are in lib/username.ts. */
export const usernameCheckSchema = z.strictObject({
  username: z.string({ error: 'must be a string' }).min(1, { error: 'must not be empty' }).max(200, { error: 'is too long' }),
})

/** DELETE /api/user */
export const deleteAccountSchema = z.strictObject({})

/** POST /api/likes */
export const likeToggleSchema = z.strictObject({ postId: id })

/** Up to this many articles per batched like-state request (one page of cards). */
export const LIKES_BATCH_MAX = 60

/** Comma-separated ids (`1,2,3`), 1 to LIKES_BATCH_MAX distinct ids. */
const idList = z
  .string()
  .max(LIKES_BATCH_MAX * 16, { error: 'too many ids' })
  .regex(/^\d{1,15}(,\d{1,15})*$/, { error: 'must be comma-separated ids' })
  .transform((value) => [...new Set(value.split(',').map(Number))])
  .pipe(
    z
      .array(z.number().int().positive({ error: 'must be positive integer ids' }))
      .max(LIKES_BATCH_MAX, { error: `must have at most ${LIKES_BATCH_MAX} ids` }),
  )

/** GET /api/likes (query): one article (`postId`) or a batch for post cards (`ids`). */
export const likesQuerySchema = z
  .strictObject({ postId: id.optional(), ids: idList.optional() })
  .refine((value) => (value.postId !== undefined) !== (value.ids !== undefined), {
    error: 'provide either postId or ids',
  })

/** POST /api/comments */
export const commentCreateSchema = z.strictObject({ postId: id, parentId: id.optional(), body })

/** PATCH /api/comments */
export const commentEditSchema = z.strictObject({ id, body })

/** DELETE /api/comments */
export const commentDeleteSchema = z.strictObject({ id })

/** GET /api/comments/mine (query) */
export const commentsMineQuerySchema = z.strictObject({ postId: id })

/** GET /api/notifications (query) */
export const notificationsListSchema = z.strictObject({
  page: z
    .string()
    .regex(/^\d{1,6}$/, { error: 'must be a positive integer' })
    .transform(Number)
    .pipe(z.number().int().min(1))
    .optional(),
})

/** PATCH /api/notifications: mark the listed notifications, or all of them, as read. */
export const notificationsMarkReadSchema = z
  .strictObject({
    ids: z.array(id).min(1, { error: 'must not be empty' }).max(100, { error: 'must have at most 100 items' }).optional(),
    all: z.literal(true, { error: 'must be true' }).optional(),
  })
  .refine((value) => (value.ids !== undefined) !== (value.all !== undefined), {
    error: 'provide either ids or all',
  })

/** DELETE /api/notifications */
export const notificationsDeleteSchema = z.strictObject({ id })

/** POST /api/views and POST /api/shares */
export const viewSchema = z.strictObject({ postId: id })
export const shareSchema = z.strictObject({ postId: id })

export type SignUpInput = z.output<typeof signUpSchema>
export type SignInInput = z.output<typeof signInSchema>
export type ForgotInput = z.output<typeof forgotSchema>
export type ResetInput = z.output<typeof resetSchema>
export type ProfileUpdateInput = z.output<typeof profileUpdateSchema>
export type LikeToggleInput = z.output<typeof likeToggleSchema>
export type CommentCreateInput = z.output<typeof commentCreateSchema>
export type CommentEditInput = z.output<typeof commentEditSchema>
export type CommentDeleteInput = z.output<typeof commentDeleteSchema>
export type NotificationsMarkReadInput = z.output<typeof notificationsMarkReadSchema>
export type NotificationsDeleteInput = z.output<typeof notificationsDeleteSchema>
export type CounterInput = z.output<typeof viewSchema>
