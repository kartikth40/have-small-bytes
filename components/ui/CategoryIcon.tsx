import type { ReactNode } from 'react'
import { resolveCategoryColor } from '@/lib/categoryColors'
import { resolveCategoryIcon, type CategoryIconName } from '@/lib/categoryIcons'

/** Line icons on a 24 px grid; stroke and caps are set on the <svg>. */
const SHAPES: Record<CategoryIconName, ReactNode> = {
  chip: (
    <>
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <rect x="10" y="10" width="4" height="4" rx="0.5" />
      <path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3" />
    </>
  ),
  flask: (
    <>
      <path d="M9 3h6M10 3v6.5L4.7 18.6A1.6 1.6 0 0 0 6.1 21h11.8a1.6 1.6 0 0 0 1.4-2.4L14 9.5V3" />
      <path d="M7.5 14h9" />
    </>
  ),
  sigma: <path d="M18 5H6l6.5 7L6 19h12" />,
  planet: (
    <>
      <circle cx="12" cy="12" r="5" />
      <ellipse cx="12" cy="12" rx="10" ry="3.5" transform="rotate(-25 12 12)" />
    </>
  ),
  brain: (
    <>
      <path d="M12 5v14" />
      <path d="M12 5a3 3 0 0 0-5.5 1.5A3.5 3.5 0 0 0 4.5 12a3.5 3.5 0 0 0 2.5 3.3A3 3 0 0 0 12 19" />
      <path d="M12 5a3 3 0 0 1 5.5 1.5A3.5 3.5 0 0 1 19.5 12a3.5 3.5 0 0 1-2.5 3.3A3 3 0 0 1 12 19" />
    </>
  ),
  lightbulb: (
    <>
      <path d="M9.5 18h5M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
    </>
  ),
  columns: (
    <>
      <path d="M3 8l9-5 9 5z" />
      <path d="M6 11v7M10 11v7M14 11v7M18 11v7M3 21h18" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </>
  ),
  sprout: (
    <>
      <path d="M12 21v-9" />
      <path d="M12 12c0-4 2.5-6.5 7-6.5 0 4-2.5 6.5-7 6.5z" />
      <path d="M12 14.5c0-3-2-5-6.5-5 0 3.2 2 5 6.5 5z" />
    </>
  ),
  book: (
    <>
      <path d="M5 19.5A1.5 1.5 0 0 1 6.5 18H19V3H6.5A1.5 1.5 0 0 0 5 4.5z" />
      <path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3" />
    </>
  ),
  hash: <path d="M5 9h14M5 15h14M10 4L8 20M16 4l-2 16" />,
}

export type CategoryIconProps = {
  /** Icon name from lib/categoryIcons.ts; unknown or missing falls back to `hash`. */
  name?: string | null
  /** Pixel size (default 16). */
  size?: 12 | 14 | 16 | 18
  /**
   * Palette colour. When set (or when `slug` is set), the icon is wrapped in a `data-cat-color`
   * element. Omit both to inherit `--cat-icon` from the nearest `[data-cat-color]` ancestor.
   */
  color?: string | null
  slug?: string
}

/**
 * Decorative category icon (aria-hidden): always pair it with the category name. Server-safe, no hooks.
 * Coloured by `--cat-icon` (see styles/ui/categories.scss).
 */
export function CategoryIcon({ name, size = 16, color, slug }: CategoryIconProps) {
  const icon = (
    <svg
      className="cat-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {SHAPES[resolveCategoryIcon(name)]}
    </svg>
  )
  if (color === undefined && slug === undefined) return icon
  return (
    <span
      data-cat-color={resolveCategoryColor(color, slug ?? '')}
      style={{ display: 'inline-flex', flex: 'none' }}
      aria-hidden="true"
    >
      {icon}
    </span>
  )
}
