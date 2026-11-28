import type { ReactNode } from 'react'
import { getAuthor, type PostCard as PostCardData } from '@/lib/cal'
import { loadStats } from '@/components/home/loadStats'
import { PageContent } from '@/components/home/PageContent'
import { PaginationNav } from '@/components/PaginationNav'
import { PostList } from '@/components/PostList'

type Props = {
  posts: PostCardData[]
  page: number
  totalPages: number
  hrefFor: (page: number) => string
  label: string
  aside?: ReactNode
}

/** Listing body: post rows, pagination, and the aside column. */
export async function ListingBody({ posts, page, totalPages, hrefFor, label, aside }: Props) {
  const [author, statsById] = await Promise.all([getAuthor(), loadStats(posts)])

  return (
    <PageContent aside={aside}>
      <PostList posts={posts} author={author} statsById={statsById} headingLevel={2} variant="rows" />
      <PaginationNav page={page} totalPages={totalPages} hrefFor={hrefFor} label={label} />
    </PageContent>
  )
}
