import type { AuthorView, PostCard as PostCardData, PostStatsView } from '@/lib/cal'
import { PostCard } from '@/components/PostCard'
import styles from '@/styles/ui/pages/home.module.scss'

export type FeaturedPostsProps = {
  /** First post is the feature card; up to three more become compact cards in a row below it. */
  posts: PostCardData[]
  author?: AuthorView
  statsById?: Record<string, PostStatsView>
}

/** Home feature block. Renders nothing when empty. */
export function FeaturedPosts({ posts, author, statsById }: FeaturedPostsProps) {
  if (posts.length === 0) return null
  const [lead, ...rest] = posts
  const side = rest.slice(0, 3)

  return (
    <section aria-labelledby="featured-title" className="stack-4">
      <div className="section-header">
        <h2 id="featured-title">Featured</h2>
      </div>
      <div className={styles.featured}>
        <PostCard post={lead!} author={author} stats={statsById?.[lead!.id]} variant="feature" headingLevel={3} eager />
        {side.length > 0 ? (
          <div className={styles.side}>
            {side.map((post) => (
              <PostCard key={post.id} post={post} author={author} stats={statsById?.[post.id]} variant="compact" headingLevel={3} />
            ))}
          </div>
        ) : null}
      </div>
    </section>
  )
}
