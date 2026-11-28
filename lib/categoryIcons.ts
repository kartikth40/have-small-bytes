/**
 * Category icon names. Plain module (no server-only import, relative imports only): read by the
 * Payload collection, the seed script, the CAL DTO mapper and components/ui/CategoryIcon.tsx.
 * The SVG paths live in components/ui/CategoryIcon.tsx.
 */
export const CATEGORY_ICONS = [
  'chip',
  'flask',
  'sigma',
  'planet',
  'brain',
  'lightbulb',
  'columns',
  'globe',
  'sprout',
  'book',
  'hash',
] as const

export type CategoryIconName = (typeof CATEGORY_ICONS)[number]

export const DEFAULT_CATEGORY_ICON: CategoryIconName = 'hash'

export const isCategoryIcon = (value: unknown): value is CategoryIconName =>
  typeof value === 'string' && (CATEGORY_ICONS as readonly string[]).includes(value)

/** Stored icon when valid, otherwise the generic `hash`. */
export function resolveCategoryIcon(icon: unknown): CategoryIconName {
  return isCategoryIcon(icon) ? icon : DEFAULT_CATEGORY_ICON
}
