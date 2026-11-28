import { CategoryIcon } from './CategoryIcon'

/**
 * Kept for compatibility: now renders the category icon (14 px by default) instead of a dot.
 * Decorative: always pair it with the category name. Server and client safe.
 * Pass `slug` so a missing colour falls back to the same slug-derived pick as the CAL DTO.
 */
export function CategoryDot({
  color,
  slug = '',
  icon,
  size = 14,
}: {
  color?: string | null
  slug?: string
  icon?: string | null
  size?: 12 | 14 | 16 | 18
}) {
  return <CategoryIcon name={icon} color={color} slug={slug} size={size} />
}
