import type { AuthorView, PostCard as PostCardData } from '@/lib/cal'
import { PostCard } from '@/components/PostCard'
import styles from '@/styles/ui/pages/cards.module.scss'
import type { StatsById } from '@/components/home/format'

export type PostListProps = {
  posts: PostCardData[]
  author?: AuthorView
  statsById?: StatsById
  headingLevel?: 2 | 3
  /** rows (default): Linear list rows. grid: cards in a responsive grid. */
  variant?: 'grid' | 'rows'
}

/** Rows or grid of post cards. Every card is a server-rendered link; no client JavaScript. */
export function PostList({ posts, author, statsById, headingLevel = 2, variant = 'rows' }: PostListProps) {
  const grid = variant === 'grid'
  return (
    <div className={grid ? styles.grid : styles.rows}>
      {posts.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          author={author}
          stats={statsById?.[post.id]}
          headingLevel={headingLevel}
          variant={grid ? 'default' : 'row'}
        />
      ))}
    </div>
  )
}
