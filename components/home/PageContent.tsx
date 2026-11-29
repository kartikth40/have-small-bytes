import type { ReactNode } from 'react'
import Link from 'next/link'

import { getCategoryTree, listPosts, type PostCard as PostCardData } from '@/lib/cal'
import { CategoryDot } from '@/components/ui/CategoryDot'
import { getSupportUrl } from '@/components/support/SupportCard'
import { CoffeeIcon, SupportLink } from '@/components/support/SupportLink'
import supportStyles from '@/styles/ui/support.module.scss'
import styles from '@/styles/ui/pages/home.module.scss'

import type { StatsById } from './format'

/**
 * Topics list (all categories with their children).
 * `compact` (side panel): short names, 12 px text and icons. `currentSlug` marks the open category.
 */
export async function TopicsWidget({ compact = false, currentSlug }: { compact?: boolean; currentSlug?: string } = {}) {
  const tree = await getCategoryTree()
  if (tree.length === 0) return null
  const iconSize = compact ? 12 : 14
  const label = (c: { name: string; shortName: string | null }) => (compact ? (c.shortName ?? c.name) : c.name)
  const cls = (slug: string, child: boolean) =>
    [
      styles.topicLink,
      compact ? styles.topicLinkSm : '',
      child ? styles.child : '',
      slug === currentSlug ? styles.topicActive : '',
    ]
      .filter(Boolean)
      .join(' ')

  return (
    <nav aria-labelledby="aside-topics">
      <h2 id="aside-topics" className={styles.widgetTitle}>
        Topics
      </h2>
      <ul className={styles.widgetList}>
        {tree.flatMap((cat) => [
          <li key={cat.id}>
            <Link
              href={`/category/${encodeURIComponent(cat.slug)}`}
              className={cls(cat.slug, false)}
              title={compact ? cat.name : undefined}
              aria-current={cat.slug === currentSlug ? 'page' : undefined}
            >
              <CategoryDot color={cat.color} slug={cat.slug} icon={cat.icon} size={iconSize} />
              {label(cat)}
            </Link>
          </li>,
          ...cat.children.map((child) => (
            <li key={child.id}>
              <Link
                href={`/category/${encodeURIComponent(child.slug)}`}
                className={cls(child.slug, true)}
                title={compact ? child.name : undefined}
                aria-current={child.slug === currentSlug ? 'page' : undefined}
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
  statsById: StatsById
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

/** The newest articles, as compact title links (same look as Popular, without numbers). */
export async function LatestWidget({ limit = 5 }: { limit?: number } = {}) {
  const recent = await listPosts({ page: 1 })
  const posts = recent.items.slice(0, limit)
  if (posts.length === 0) return null

  return (
    <section aria-labelledby="aside-latest">
      <h2 id="aside-latest" className={styles.widgetTitle}>
        Latest
      </h2>
      <ul className={styles.popularList}>
        {posts.map((post) => (
          <li key={post.id}>
            <Link href={`/post/${post.slug}`} className={`${styles.popularLink} clamp-2`}>
              {post.title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** RSS link for the side panel. */
/** RSS, plus the "Buy me a coffee" link when one is set in Site settings. */
export async function SubscribeWidget() {
  const supportUrl = await getSupportUrl('panel')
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
      {supportUrl ? (
        <SupportLink
          url={supportUrl}
          location="panel"
          className={`${styles.topicLink} ${styles.topicLinkSm} ${supportStyles.inlineIcon}`}
        >
          <CoffeeIcon size={12} />
          Buy me a coffee
        </SupportLink>
      ) : null}
    </section>
  )
}

/**
 * Page layout shared by the home page and every listing page (all articles, category, tag,
 * search): main column plus the full-height side panel that runs down to the footer, with its
 * content sticky under the header (from 1024 px; hidden below).
 *
 * Without `aside` the panel shows Topics (compact, `currentSlug` highlighted), Latest and Subscribe.
 */
export function PageContent({
  children,
  aside,
  currentSlug,
}: {
  children: ReactNode
  aside?: ReactNode
  currentSlug?: string
}) {
  return (
    // data-layout="home": base.scss drops the footer's top margin so the panel meets the footer.
    <div className={`page ${styles.homeLayout}`} data-layout="home">
      <div className={`${styles.homeMain} stack-6`}>{children}</div>
      <aside className={styles.panel} aria-label="Sidebar">
        <div className={styles.panelInner}>
          {aside ?? (
            <>
              <TopicsWidget compact currentSlug={currentSlug} />
              <LatestWidget />
              <SubscribeWidget />
            </>
          )}
        </div>
      </aside>
    </div>
  )
}
