import type { CategoryView } from '@/lib/cal'
import { CategoryBadge } from '@/components/ui/CategoryBadge'
import styles from '@/styles/ui/pages/taxonomy.module.scss'

/** Links to the direct children of a category as category pills. */
export function SubcategoryChips({ items }: { items: CategoryView[] }) {
  if (items.length === 0) return null
  return (
    <nav className={styles.subs} aria-label="Sub-categories">
      <ul className={styles.subList}>
        {items.map((c) => (
          <li key={c.id}>
            <CategoryBadge category={{ name: c.shortName ?? c.name, slug: c.slug, color: c.color, icon: c.icon }} size="md" />
          </li>
        ))}
      </ul>
    </nav>
  )
}
