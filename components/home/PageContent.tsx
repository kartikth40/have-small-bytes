import type { ReactNode } from 'react'
import Link from 'next/link'

import { getCategoryTree, listPosts, type PostCard as PostCardData, type PostStatsView } from '@/lib/cal'
import { PostCard } from '@/components/PostCard'
import { CategoryDot } from '@/components/ui/CategoryDot'
import styles from '@/styles/ui/pages/home.module.scss'

/**
 * Topics list only (all categories with their children). Used by the default aside and the home page.
 * `compact` (home side panel): short names, 12 px text and icons.
 */
export async function TopicsWidget({ compact = false }: { compact?: boolean } = {}) {
  const tree = await getCategoryTree()
  if (tree.length === 0) return null
  const linkClass = compact ? `${styles.topicLink} ${styles.topicLinkSm}` : styles.topicLink
  const iconSize = compact ? 12 : 14
  const label = (c: { name: string; shortName: string | null }) => (compact ? (c.shortName ?? c.name) : c.name)

  return (
    <nav aria-labelledby="aside-topics">
      <h2 id="aside-topics" className={styles.widgetTitle}>
        Topics
      </h2>
      <ul className={styles.widgetList}>
        {tree.flatMap((cat) => [
          <li key={cat.id}>
            <Link href={`/category/${cat.slug}`} className={linkClass} title={compact ? cat.name : undefined}>
              <CategoryDot color={cat.color} slug={cat.slug} icon={cat.icon} size={iconSize} />
              {label(cat)}
            </Link>
          </li>,
          ...cat.children.map((child) => (
            <li key={child.id}>
              <Link
                href={`/category/${child.slug}`}
                className={`${linkClass} ${styles.child}`}
                title={compact ? child.name : undefined}
              >
                <CategoryDot color={child.color} slug={child.slug} icon={child.icon} size={iconSize} />
                {label(child)}
              </Link>
            </li>
          )),
        ])}
      </ul>
    </nav>
  )
}

/**
 * Most-viewed posts among those already loaded for the page (no extra query). Top five by views;
 * renders nothing when no post has any views yet.
 */
export function PopularWidget({
  posts,
  statsById,
  limit = 5,
}: {
  posts: PostCardData[]
  statsById: Record<string, PostStatsView>
  limit?: number
}) {
  const unique = [...new Map(posts.map((p) => [p.id, p])).values()]
  const top = unique
    .map((post) => ({ post, views: statsById[post.id]?.views ?? 0 }))
    .filter((x) => x.views > 0)
    .sort((a, b) => b.views - a.views)
    .slice(0, limit)
  if (top.length === 0) return null

  return (
    <section aria-labelledby="aside-popular">
      <h2 id="aside-popular" className={styles.widgetTitle}>
        Popular
      </h2>
      <ol className={styles.popularList}>
        {top.map(({ post }, i) => (
          <li key={post.id}>
            <span className={styles.popularRank} aria-hidden="true">
              {i + 1}
            </span>
            <Link href={`/post/${post.slug}`} className={`${styles.popularLink} clamp-2`}>
              {post.title}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** RSS link for the side panel. */
export function SubscribeWidget() {
  return (
    <section aria-labelledby="aside-subscribe">
      <h2 id="aside-subscribe" className={styles.widgetTitle}>
        Subscribe
      </h2>
      <a href="/feed.xml" className={styles.topicLink + ' ' + styles.topicLinkSm}>
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M5 11a8 8 0 0 1 8 8M5 4a15 15 0 0 1 15 15" />
          <circle cx="6" cy="18" r="1.5" fill="currentColor" stroke="none" />
        </svg>
        RSS feed
      </a>
    </section>
  )
}

async function LatestWidget() {
  const recent = await listPosts({ page: 1 })
  const posts = recent.items.slice(0, 3)
  if (posts.length === 0) return null

  return (
    <section aria-labelledby="aside-latest">
      <h2 id="aside-latest" className={styles.widgetTitle}>
        Latest
      </h2>
      <div className={styles.latestList}>
        {posts.map((post) => (
          <PostCard key={post.id} post={post} variant="compact" headingLevel={3} />
        ))}
      </div>
    </section>
  )
}

/**
 * Two-column layout: main column and a 280 px aside that sticks under the header from 1024 px.
 * Without `aside` it renders the default Topics and Latest widgets.
 */
export function PageContent({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className={`page section ${styles.layout}`}>
      <div className={styles.main}>{children}</div>
      <aside className={styles.aside} aria-label="Sidebar">
        {aside ?? (
          <>
            <TopicsWidget />
            <LatestWidget />
          </>
        )}
      </aside>
    </div>
  )
}
