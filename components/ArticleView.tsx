import Link from 'next/link'

import type { AuthorView, PostCard as PostCardData, PostStatsView, PostView } from '@/lib/cal'
import styles from '@/styles/ui/pages/article.module.scss'
import '@/styles/interactions.scss'
import '@/styles/rich-text.scss'

import { AuthorByline } from './article/Author'
import { FeedbackButtons, type FeedbackButtonsProps } from './article/FeedbackButtons'
import { formatShortDate, httpHref } from './article/format'
import { TableOfContents } from './article/TableOfContents'
import { buildToc } from './article/toc'
import { ViewCounter } from './article/ViewCounter'
import { coverPlaceholder, coverPlaceholderSrc } from '@/lib/placeholders'

import { CmsImage } from './CmsImage'
import { CommentSection } from './CommentSection'
import type { CommentData } from './comments/types'
import { PostCard } from './PostCard'
import { ReadingProgress } from './ReadingProgress'
import { RichText } from './rich-text/RichText'
import { CategoryBadge } from './ui/CategoryBadge'
import { SupportCard } from './support/SupportCard'
import { ViewTracker } from './ViewTracker'

/** Which interaction controls to render. Decided on the server from the FEATURE_* toggles. */
export type ArticleInteractions = {
  likes: boolean
  /** Sharing records a count; it does not depend on a reader account. */
  share: boolean
  /** Absent when comments are disabled. */
  comments?: { items: CommentData[]; maxLength: number }
}

export type ArticleViewProps = {
  /** Omitted for previews, so no counters or reader controls appear. */
  interactions?: ArticleInteractions
  post: PostView
  /** Draft preview or live preview: shows a banner so the page is never mistaken for the published one. */
  draft?: boolean
  /** View, share and like counts. Omitted section when absent. */
  stats?: PostStatsView
  /** Editor's public profile. Byline is omitted when absent. */
  author?: AuthorView
  /** Related articles. The section is omitted when absent or empty. */
  related?: PostCardData[]
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  )
}

/**
 * Server component. The article shared by the public post page, the Draft_Preview_Link page and
 * the live preview (Requirements 4.10, 8.9): a left-aligned reading column up to 880 px, with a
 * table of contents and the like / comment / share buttons in a 200 px right rail from 1024 px.
 */
export function ArticleView({ post, draft = false, stats, author, related, interactions }: ArticleViewProps) {
  const published = formatShortDate(post.publishedAt)
  const updatedRaw = formatShortDate(post.updatedAt)
  const updated = updatedRaw && updatedRaw !== published ? updatedRaw : null
  const minutes = post.readingTime > 0 ? post.readingTime : null
  const sources = post.sources.filter((s) => s.label.trim() !== '' && httpHref(s.url) !== null)
  const showInteractions = Boolean(interactions) && !draft
  const toc = buildToc(post.content)
  const relatedPosts = (related ?? []).slice(0, 3)

  const feedback: FeedbackButtonsProps | undefined =
    interactions && showInteractions
      ? {
          postId: post.id,
          title: post.title,
          likes: interactions.likes,
          share: interactions.share,
          // Deleted placeholders (kept for their replies) are not counted.
          commentCount: interactions.comments ? interactions.comments.items.filter((c) => !c.deleted).length : null,
          likeCount: stats?.likes ?? 0,
          shareCount: stats?.shares ?? 0,
        }
      : undefined
  const hasFeedback = Boolean(feedback && (feedback.likes || feedback.share || feedback.commentCount !== null))
  const hasToc = toc.length >= 2

  return (
    <>
    <ReadingProgress />
    <div className={styles.layout}>
      <div className={styles.main}>
        {draft ? (
          <p className={styles.draftBanner} role="status">
            <span className={styles.previewTag}>Preview</span>
            Latest saved draft. This is not the published article; readers cannot see this page.
          </p>
        ) : null}

        <article>
          {post.demo ? (
            <p className={styles.demoBanner} role="note">
              <strong>Demo post.</strong> This is sample content for testing the site, not a real article.
            </p>
          ) : null}
          <header className={styles.header}>
            {post.category ? <CategoryBadge category={post.category} /> : null}
            <h1 className={styles.title}>{post.title}</h1>
            {post.excerpt ? <p className={styles.lede}>{post.excerpt}</p> : null}

            <div className={styles.meta}>
              {author?.name ? <AuthorByline author={author} /> : null}
              {published ? (
                <time className={styles.metaItem} dateTime={post.publishedAt ?? undefined}>
                  {published}
                </time>
              ) : null}
              {updated ? (
                <time className={styles.metaItem} dateTime={post.updatedAt ?? undefined}>
                  Updated {updated}
                </time>
              ) : null}
              {minutes ? (
                <span className={styles.metaItem}>
                  <ClockIcon />
                  {minutes} min read
                </span>
              ) : null}
              {stats && !draft ? <ViewCounter views={stats.views} /> : null}
            </div>
          </header>

          {hasFeedback && feedback ? (
            <div className={`${styles.inlineActions} ${styles.inlineActionsTop}`}>
              <FeedbackButtons {...feedback} />
            </div>
          ) : null}

          <figure className={styles.coverFigure}>
            {/* Above the fold: eager loading and high fetch priority. The category placeholder is
                shown when there is no cover or it fails to load. */}
            <CmsImage
              image={post.cover ?? coverPlaceholder(post.category?.color)}
              eager
              className="cover"
              sizes="(min-width: 768px) 720px, 100vw"
              fallbackSrc={coverPlaceholderSrc(post.category?.color)}
            />
            {post.cover?.caption ? <figcaption className={styles.coverCaption}>{post.cover.caption}</figcaption> : null}
          </figure>

          <div data-article-body className={styles.body}>
            <RichText data={post.content} articleId={post.id} className="rt" />
          </div>

          {post.tags.length > 0 ? (
            <nav className={styles.tags} aria-label="Tags">
              {post.tags.map((tag) => (
                <Link key={tag.id} className="pill" href={`/tag/${encodeURIComponent(tag.slug)}`}>
                  #{tag.name}
                </Link>
              ))}
            </nav>
          ) : null}

          {sources.length > 0 ? (
            <section className={styles.sources} aria-labelledby="article-sources-heading">
              <h2 id="article-sources-heading">Sources</h2>
              <ol>
                {sources.map((s) => (
                  <li key={`${s.url}|${s.label}`}>
                    <a href={httpHref(s.url) ?? undefined} rel="noopener noreferrer" target="_blank">
                      {s.label}
                    </a>
                    {s.note ? <span className={styles.sourceNote}> {s.note}</span> : null}
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </article>

        {hasFeedback && feedback ? (
          <div className={`${styles.inlineActions} ${styles.inlineActionsEnd}`}>
            <FeedbackButtons {...feedback} />
          </div>
        ) : null}

        {/* After the article, before the comments. Not on drafts or demo posts. */}
        {!draft && !post.demo ? <SupportCard postId={post.id} /> : null}

        {showInteractions ? <ViewTracker postId={post.id} readingTime={post.readingTime} /> : null}

        {interactions?.comments && showInteractions ? (
          <section id="comments" className={styles.comments} aria-label="Comments">
            <CommentSection
              postId={post.id}
              initialComments={interactions.comments.items}
              maxLength={interactions.comments.maxLength}
            />
          </section>
        ) : null}

        {relatedPosts.length > 0 ? (
          <section className={styles.related} aria-labelledby="related-heading">
            <h2 id="related-heading" className={styles.relatedTitle}>
              Related
            </h2>
            <div className={styles.relatedGrid}>
              {relatedPosts.map((p) => (
                <PostCard key={p.id} post={p} variant="default" headingLevel={3} />
              ))}
            </div>
          </section>
        ) : null}
      </div>

      {hasToc || hasFeedback ? (
        <aside className={styles.rail} aria-label="Article tools">
          <div className={styles.railInner}>
            {hasFeedback && feedback ? (
              <div className={styles.railActions}>
                <FeedbackButtons {...feedback} />
              </div>
            ) : null}
            {hasToc ? <TableOfContents items={toc} /> : null}
          </div>
        </aside>
      ) : null}
    </div>
    </>
  )
}
