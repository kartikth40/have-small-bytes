export const SLUG_MAX_LENGTH = 100
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const FOLD_MAP: Record<string, string> = {
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  đ: 'd',
  ð: 'd',
  þ: 'th',
  ł: 'l',
  ı: 'i',
}

function asciiFold(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[ßæœøđðþłı]/g, (ch) => FOLD_MAP[ch] ?? ch)
}

/**
 * Builds a slug from free text. Returns '' when nothing usable remains.
 * Result is idempotent: slugify(slugify(x)) === slugify(x).
 */
export function slugify(input: string): string {
  const folded = asciiFold(String(input ?? '')).toLowerCase()
  const dashed = folded.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return dashed.slice(0, SLUG_MAX_LENGTH).replace(/-+$/g, '')
}

/** True when the value is a valid slug: lowercase letters, digits and single hyphens, max 100 chars. */
export function validateSlug(value: unknown): value is string {
  return typeof value === 'string' && value.length <= SLUG_MAX_LENGTH && SLUG_PATTERN.test(value)
}
