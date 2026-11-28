import { getAuthor, type PostCard as PostCardData } from '@/lib/cal'
import { loadStats } from '@/components/home/loadStats'
import { PaginationNav } from '@/components/PaginationNav'
import { PostList } from '@/components/PostList'

type Props = {
  posts: PostCardData[]
  page: number
  totalPages: number
  hrefFor: (page: number) => string
  label: string
}

/** Listing body: post rows and pagination. The page layout (PageContent) is the caller's. */
export async function ListingBody({ posts, page, totalPages, hrefFor, label }: Props) {
  const [author, statsById] = await Promise.all([getAuthor(), loadStats(posts)])

  return (
    <div className="stack-4">
      <PostList posts={posts} author={author} statsById={statsById} headingLevel={2} variant="rows" />
      <PaginationNav page={page} totalPages={totalPages} hrefFor={hrefFor} label={label} />
    </div>
  )
}
