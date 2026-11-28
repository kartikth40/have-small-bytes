import Link from 'next/link'

import type { AuthorView, PostCard as PostCardData } from '@/lib/cal'
import { CategoryBadge } from '@/components/ui/CategoryBadge'
import { CmsImage } from '@/components/CmsImage'
import { LikeButton } from '@/components/LikeButton'
import { coverPlaceholder, coverPlaceholderSrc } from '@/lib/placeholders'
import { formatCompact, formatCount, formatDate, type CardStats } from '@/components/home/format'
import styles from '@/styles/ui/pages/cards.module.scss'

export type PostCardProps = {
  post: PostCardData
  /** Accepted for API compatibility. The single author is not repeated on every card. */
  author?: AuthorView
  /** View, like and comment counts, fetched server-side by the page (components/home/loadStats.ts). */
  stats?: CardStats
  /** Above-the-fold image. Every other card image is lazy. */
  eager?: boolean
  /** Heading level of the card title. Default 2. */
  headingLevel?: 2 | 3
  /** default: grid card. row: list row. compact: title and meta. feature: home lead story. */
  variant?: 'default' | 'compact' | 'row' | 'feature'
}

const Sep = () => (
  <span className={styles.sep} aria-hidden="true">
    ·
  </span>
)

const ICON = {
  width: 13,
  height: 13,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: false,
}

const plural = (n: number, one: string, many: string) => `${formatCount(n)} ${n === 1 ? one : many}`

/**
 * Views, likes and comments as icon + count. Stays on one line and wraps as a unit on narrow screens.
 * The comments count links to the article's comment section and sits above the full-card title link.
 */
function Stats({ stats, href, postId }: { stats: CardStats; href: string; postId: string }) {
  return (
    <span className={styles.stats}>
      <span className={styles.stat} title={plural(stats.views, 'view', 'views')}>
        <svg {...ICON}>
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
        <span className="visually-hidden">{plural(stats.views, 'view', 'views')}</span>
        <span aria-hidden="true">{formatCompact(stats.views)}</span>
      </span>
      {stats.likes !== null ? (
        // Client island: like / unlike straight from the card (batched state load, see LikeButton).
        <LikeButton
          postId={postId}
          initialCount={stats.likes}
          variant="inline"
          className={`${styles.stat} ${styles.statAction}`}
          likedClassName={styles.statLiked}
        />
      ) : null}
      {stats.comments !== null ? (
        <Link
          href={`${href}#comments`}
          className={`${styles.stat} ${styles.statAction}`}
          title={plural(stats.comments, 'comment', 'comments')}
        >
          <svg {...ICON}>
            <path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.3c-1.3 0-2.5-.3-3.6-.7L3.5 20.5l1.5-4.6A8 8 0 0 1 4 11.5 8.4 8.4 0 0 1 12.5 3.2 8.4 8.4 0 0 1 21 11.5z" />
          </svg>
          <span className="visually-hidden">{plural(stats.comments, 'comment', 'comments')}</span>
          <span aria-hidden="true">{formatCompact(stats.comments)}</span>
        </Link>
      ) : null}
    </span>
  )
}

function Meta({ post, stats }: { post: PostCardData; stats?: CardStats }) {
  return (
    <p className={styles.meta}>
      {post.demo ? (
        <>
          <span className={styles.demoTag}>Demo</span>
          <Sep />
        </>
      ) : null}
      {post.publishedAt ? (
        <>
          <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
          <Sep />
        </>
      ) : null}
      <span>{post.readingTime} min read</span>
      {stats ? <Stats stats={stats} href={`/post/${post.slug}`} postId={post.id} /> : null}
    </p>
  )
}

/** One article card in the Linear style. Server component; only the like button is a client island. */
export function PostCard({ post, stats, eager = false, headingLevel = 2, variant = 'default' }: PostCardProps) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  const href = `/post/${post.slug}`
  const cat = post.category
  // Every card has an image: the cover, or the category's placeholder (also used if the cover fails to load).
  const fallbackSrc = coverPlaceholderSrc(cat?.color)
  const cover = post.cover ? { ...post.cover, decorative: true } : coverPlaceholder(cat?.color)
  // The class keeps the global `a:not([class])` accent colour off card titles (they stay --text,
  // visited or not, whatever the stylesheet order).
  const title = (
    <Heading className={styles.title}>
      <Link href={href} className={styles.titleLink}>
        {post.title}
      </Link>
    </Heading>
  )

  if (variant === 'compact') {
    return (
      <article className={`${styles.card} ${styles.compact}`}>
        {title}
        <Meta post={post} stats={stats} />
      </article>
    )
  }

  if (variant === 'row') {
    return (
      <article className={`${styles.card} ${styles.row}`}>
        {/* Thumbnail first (left). */}
        <CmsImage image={cover} eager={eager} sizes="112px" className="thumb thumb--list" fallbackSrc={fallbackSrc} />
        <div className={styles.body}>
          {title}
          {post.excerpt ? <p className={styles.excerpt}>{post.excerpt}</p> : null}
          <div className={styles.metaLine}>
            <Meta post={post} stats={stats} />
            {/* A real link, lifted above the row's full-card title link (badgeSlot z-index). */}
            {cat ? (
              <span className={styles.badgeSlot}>
                <CategoryBadge category={cat} />
              </span>
            ) : null}
          </div>
        </div>
      </article>
    )
  }

  if (variant === 'feature') {
    return (
      <article className={`${styles.card} ${styles.feature} ${styles.hasImage}`}>
        <CmsImage
          image={cover}
          eager={eager}
          sizes="(min-width: 768px) 560px, 100vw"
          className="thumb thumb--feature"
          fallbackSrc={fallbackSrc}
        />
        <div className={styles.body}>
          {cat ? (
            <div className={styles.badgeSlot}>
              <CategoryBadge category={cat} />
            </div>
          ) : null}
          {title}
          {post.excerpt ? <p className={`${styles.excerpt} clamp-3`}>{post.excerpt}</p> : null}
          <Meta post={post} stats={stats} />
        </div>
      </article>
    )
  }

  return (
    <article className={`${styles.card} ${styles.default}`}>
      <CmsImage image={cover} eager={eager} sizes="240px" className="thumb" fallbackSrc={fallbackSrc} />
      <div className={styles.body}>
        {cat ? (
          <div className={styles.badgeSlot}>
            <CategoryBadge category={cat} />
          </div>
        ) : null}
        {title}
        {post.excerpt ? <p className={`${styles.excerpt} clamp-2`}>{post.excerpt}</p> : null}
        <Meta post={post} stats={stats} />
      </div>
    </article>
  )
}
