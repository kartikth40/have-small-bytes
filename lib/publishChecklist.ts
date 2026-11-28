import { collectContentMediaIds, toMediaId } from './mediaRefs'

/** Publish_Checklist rule names (design section 4, "Publish_Checklist rules"). */
export const PUBLISH_RULES = [
  'cover-image',
  'cover-alt',
  'excerpt',
  'category',
  'content-alt',
  'reading-time',
  'slug-unique',
] as const

export type PublishRule = (typeof PUBLISH_RULES)[number]

export type PublishableDoc = {
  coverImage?: unknown
  excerpt?: unknown
  category?: unknown
  /** Lexical JSON. Upload nodes and figure blocks are checked for alt text. */
  content?: unknown
  /** Computed reading time in minutes; 0 or missing means the body has no words. */
  readingTime?: unknown
}

export type MediaAltInfo = { alt?: unknown; decorative?: unknown }

export type PublishContext = {
  /** Media records the document refers to, keyed by `String(id)`. A missing entry counts as no alt. */
  media: ReadonlyMap<string, MediaAltInfo>
  /** True when another post already has this slug. */
  slugTaken: boolean
}

const hasAlt = (info: MediaAltInfo | undefined): boolean =>
  info !== undefined &&
  (info.decorative === true || (typeof info.alt === 'string' && info.alt.trim() !== ''))

const isSet = (value: unknown): boolean => value !== undefined && value !== null && value !== ''

/** Returns the names of the failed rules, in a fixed order. An empty array means the Article can be published. */
export function checkPublishable(doc: PublishableDoc, context: PublishContext): PublishRule[] {
  const failed: PublishRule[] = []

  const coverId = toMediaId(doc.coverImage)
  if (coverId === undefined) failed.push('cover-image')
  else if (!hasAlt(context.media.get(String(coverId)))) failed.push('cover-alt')

  if (typeof doc.excerpt !== 'string' || doc.excerpt.trim() === '') failed.push('excerpt')

  if (!isSet(doc.category)) failed.push('category')

  const contentIds = collectContentMediaIds(doc.content)
  if (contentIds.some((id) => !hasAlt(context.media.get(String(id))))) failed.push('content-alt')

  if (typeof doc.readingTime !== 'number' || !(doc.readingTime >= 1)) failed.push('reading-time')

  if (context.slugTaken) failed.push('slug-unique')

  return failed
}

/** Error message shown in the Admin_Panel toast and the job log. */
export const publishFailureMessage = (rules: readonly string[]): string =>
  `Cannot publish. Failed rules: ${rules.join(', ')}`
