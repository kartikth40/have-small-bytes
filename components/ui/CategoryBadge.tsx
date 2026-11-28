import Link from 'next/link'
import { resolveCategoryColor } from '@/lib/categoryColors'
import { CategoryIcon } from './CategoryIcon'

export type CategoryBadgeProps = {
  category: { name: string; slug: string; color?: string | null; icon?: string | null }
  /** `sm` (12 px text, default) for meta rows and cards; `md` (13 px) for headings and filters. */
  size?: 'sm' | 'md'
  /** Link to /category/<slug> (default true). Use `false` inside an element that is already a link. */
  asLink?: boolean
}

/**
 * Pill with the category icon and name, tinted with the category's palette colour
 * (styles/ui/categories.scss, keyed by `data-cat-color`). No client hooks: usable in server and
 * client components.
 */
export function CategoryBadge({ category, size = 'sm', asLink = true }: CategoryBadgeProps) {
  const color = resolveCategoryColor(category.color, category.slug)
  const className = size === 'md' ? 'cat-badge cat-badge--md' : 'cat-badge'
  const content = (
    <>
      <CategoryIcon name={category.icon} size={size === 'md' ? 16 : 14} />
      <span className="cat-badge__label">{category.name}</span>
    </>
  )

  if (!asLink) {
    return (
      <span className={className} data-cat-color={color}>
        {content}
      </span>
    )
  }

  return (
    <Link className={className} data-cat-color={color} href={`/category/${category.slug}`}>
      {content}
    </Link>
  )
}
