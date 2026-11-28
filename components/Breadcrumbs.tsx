import Link from 'next/link'
import styles from '@/styles/ui/pages/taxonomy.module.scss'

export type BreadcrumbItem = { name: string; href: string }

/** `items` run from Home to the current page. The last item is the current page and is not a link. */
export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className={styles.crumbList}>
        {items.map((item, i) => {
          const last = i === items.length - 1
          return (
            <li key={item.href} className={styles.crumbItem}>
              {last ? (
                <span className={styles.crumbCurrent} aria-current="page">
                  {item.name}
                </span>
              ) : (
                <Link href={item.href} className={styles.crumbLink}>
                  {item.name}
                </Link>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
