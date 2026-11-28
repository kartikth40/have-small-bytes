import type { ReactNode } from 'react'
import { Breadcrumbs, type BreadcrumbItem } from '@/components/Breadcrumbs'
import { CategoryDot } from '@/components/ui/CategoryDot'
import styles from '@/styles/ui/pages/taxonomy.module.scss'

type Props = {
  crumbs: BreadcrumbItem[]
  title: string
  eyebrow?: string
  description?: string | null
  meta?: string
  /** Category colour name, slug and icon: adds the icon and a subtle tint. */
  category?: { color: string; slug: string; icon?: string | null }
  children?: ReactNode
}

/** Compact page header shared by category and tag pages. */
export function TaxonomyHeader({ crumbs, title, eyebrow, description, meta, category, children }: Props) {
  return (
    <header
      className={category ? `${styles.header} ${styles.tinted}` : styles.header}
      data-cat-color={category?.color}
    >
      <Breadcrumbs items={crumbs} />
      {eyebrow ? <p className="eyebrow" style={{ marginTop: 'var(--space-3)' }}>{eyebrow}</p> : null}
      <div className={styles.titleRow}>
        {category ? <CategoryDot color={category.color} slug={category.slug} icon={category.icon} size={18} /> : null}
        <h1 className={`page-title ${styles.title}`}>{title}</h1>
      </div>
      {description ? <p className={`page-lede ${styles.lede}`}>{description}</p> : null}
      {meta ? <p className={styles.meta}>{meta}</p> : null}
      {children}
    </header>
  )
}
