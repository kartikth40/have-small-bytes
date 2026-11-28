import Link from 'next/link'

import type { AuthorView, PostCard as PostCardData, PostStatsView } from '@/lib/cal'
import { CategoryBadge } from '@/components/ui/CategoryBadge'
import { CmsImage } from '@/components/CmsImage'
import { coverPlaceholder, coverPlaceholderSrc } from '@/lib/placeholders'
import { formatCount, formatDate } from '@/components/home/format'
import styles from '@/styles/ui/pages/cards.module.scss'

export type PostCardProps = {
  post: PostCardData
  /** Accepted for API compatibility. The single author is not repeated on every card. */
  author?: AuthorView
  /** View counts, fetched server-side by the page. */
  stats?: PostStatsView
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

function Meta({ post, stats }: { post: PostCardData; stats?: PostStatsView }) {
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
      {stats ? (
        <>
          <Sep />
          <span>{formatCount(stats.views)} views</span>
        </>
      ) : null}
    </p>
  )
}

/** One article card in the Linear style. Server component, no client JavaScript. */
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
