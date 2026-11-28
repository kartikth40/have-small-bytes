/**
 * Category badge palette. Plain module (no server-only import, relative imports only): the Payload
 * collection, the seed script, the CAL DTO mapper and the UI components all read the same list.
 * The colours themselves live in styles/ui/categories.scss, keyed by `[data-cat-color='<name>']`.
 */
export const CATEGORY_COLORS = [
  'blue',
  'teal',
  'amber',
  'indigo',
  'rose',
  'plum',
  'terracotta',
  'green',
  'sage',
  'slate',
] as const

export type CategoryColor = (typeof CATEGORY_COLORS)[number]

export const DEFAULT_CATEGORY_COLOR: CategoryColor = 'slate'

export const isCategoryColor = (value: unknown): value is CategoryColor =>
  typeof value === 'string' && (CATEGORY_COLORS as readonly string[]).includes(value)

/** Colours the slug fallback may pick: every name except the neutral default. */
const FALLBACK_COLORS = CATEGORY_COLORS.filter((c) => c !== DEFAULT_CATEGORY_COLOR)

/** Deterministic palette pick from a slug (31-multiplier string hash), used when no colour is stored. */
export function colorFromSlug(slug: string): CategoryColor {
  let hash = 0
  for (let i = 0; i < slug.length; i += 1) hash = (hash * 31 + slug.charCodeAt(i)) >>> 0
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length] as CategoryColor
}

/** Stored colour when valid, otherwise the slug-derived fallback. */
export function resolveCategoryColor(color: unknown, slug: string): CategoryColor {
  return isCategoryColor(color) ? color : colorFromSlug(slug)
}
