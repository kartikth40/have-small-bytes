import { z } from 'zod'

export const EXCERPT_MAX = 200
export const SOURCES_MAX = 20
export const SOURCE_LABEL_MAX = 200
export const SOURCE_URL_MAX = 2048
export const SOURCE_NOTE_MAX = 500
export const TAG_SLUG_MAX = 100

export type ValidationResult = { valid: true } | { valid: false; message: string }

const ok: ValidationResult = { valid: true }
const fail = (message: string): ValidationResult => ({ valid: false, message })

export function validateExcerpt(value: unknown): ValidationResult {
  if (value === undefined || value === null) return ok
  if (typeof value !== 'string') return fail('Excerpt must be text')
  if (value.length > EXCERPT_MAX) return fail(`Excerpt exceeds ${EXCERPT_MAX} characters`)
  return ok
}

export function isAbsoluteHttpUrl(value: string): boolean {
  if (value.length === 0 || value.length > SOURCE_URL_MAX) return false
  try {
    const url = new URL(value)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.length > 0
  } catch {
    return false
  }
}

const sourceSchema = z.object({
  label: z.string().min(1).max(SOURCE_LABEL_MAX),
  url: z.string().refine(isAbsoluteHttpUrl),
  note: z.string().max(SOURCE_NOTE_MAX).nullish(),
})

export type SourceEntry = z.infer<typeof sourceSchema>

export function validateSources(value: unknown): ValidationResult {
  if (value === undefined || value === null) return ok
  if (!Array.isArray(value)) return fail('Sources must be a list')
  if (value.length > SOURCES_MAX) return fail(`Sources has more than ${SOURCES_MAX} entries`)
  for (let i = 0; i < value.length; i++) {
    const result = sourceSchema.safeParse(value[i])
    if (!result.success) {
      const fields = Array.from(
        new Set(result.error.issues.map((issue) => String(issue.path[0] ?? 'entry'))),
      )
      return fail(`Source entry ${i + 1} is invalid (${fields.join(', ')})`)
    }
  }
  return ok
}

export function slugifyTagName(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, TAG_SLUG_MAX)
    .replace(/-+$/g, '')
  return slug || 'tag'
}

export interface ExistingTag {
  id?: string | number
  name: string
  slug: string
}

export interface ResolvedTag {
  id?: string | number
  name: string
  slug: string
  isNew: boolean
}

function uniqueSlug(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base
  for (let n = 2; ; n++) {
    const suffix = `-${n}`
    const candidate = base.slice(0, TAG_SLUG_MAX - suffix.length).replace(/-+$/g, '') + suffix
    if (!taken.has(candidate)) return candidate
  }
}

/**
 * Pure tag resolver. Names are trimmed, empty names dropped, and names that
 * match (case-insensitively) an existing tag or an earlier name reuse that tag.
 * New tags get a slug from their name, suffixed -2, -3, ... on collision.
 */
export function resolveTags(names: readonly string[], existing: readonly ExistingTag[]): ResolvedTag[] {
  const byName = new Map<string, ExistingTag>()
  const takenSlugs = new Set<string>()
  for (const tag of existing) {
    const key = tag.name.trim().toLowerCase()
    if (!byName.has(key)) byName.set(key, tag)
    takenSlugs.add(tag.slug)
  }

  const resolved: ResolvedTag[] = []
  const seen = new Set<string>()
  for (const raw of names) {
    const name = raw.trim()
    if (name.length === 0) continue
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)

    const match = byName.get(key)
    if (match) {
      resolved.push({ id: match.id, name: match.name, slug: match.slug, isNew: false })
      continue
    }
    const slug = uniqueSlug(slugifyTagName(name), takenSlugs)
    takenSlugs.add(slug)
    byName.set(key, { name, slug })
    resolved.push({ name, slug, isNew: true })
  }
  return resolved
}
