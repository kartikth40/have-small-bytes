import Link from 'next/link'
import { getCategoryTree } from '@/lib/cal'
import { CategoryDot } from '@/components/ui/CategoryDot'
import styles from '@/styles/ui/pages/taxonomy.module.scss'

/** "Topics" aside with the current category highlighted. */
export async function TopicsAside({ currentSlug }: { currentSlug?: string }) {
  const tree = await getCategoryTree()
  if (tree.length === 0) return null
  const cls = (active: boolean, child: boolean) =>
    [styles.topic, active ? styles.topicActive : '', child ? styles.topicChild : ''].filter(Boolean).join(' ')

  return (
    <nav className={styles.topics} aria-label="Topics">
      <h2 className={styles.topicsTitle}>Topics</h2>
      {tree.map((cat) => (
        <div key={cat.id} className={styles.topics}>
          <Link
            href={`/category/${encodeURIComponent(cat.slug)}`}
            className={cls(cat.slug === currentSlug, false)}
            aria-current={cat.slug === currentSlug ? 'page' : undefined}
          >
            <CategoryDot color={cat.color} slug={cat.slug} icon={cat.icon} />
            {cat.name}
          </Link>
          {cat.children.map((child) => (
            <Link
              key={child.id}
              href={`/category/${encodeURIComponent(child.slug)}`}
              className={cls(child.slug === currentSlug, true)}
              aria-current={child.slug === currentSlug ? 'page' : undefined}
            >
              <CategoryDot color={child.color} slug={child.slug} icon={child.icon} />
              {child.name}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  )
}
