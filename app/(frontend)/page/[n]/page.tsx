import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getAuthor, getSiteSettings, listPosts } from '@/lib/cal'
import { buildMetadata } from '@/lib/metadata'
import { parsePageParam, totalPages } from '@/lib/pagination'
import { loadStats } from '@/components/home/loadStats'
import { PageContent } from '@/components/home/PageContent'
import { PaginationNav } from '@/components/PaginationNav'
import { PostList } from '@/components/PostList'

type Props = { params: Promise<{ n: string }> }

export const generateStaticParams = () => []
export const dynamicParams = true
export const revalidate = 3600

const pagePath = (page: number) => (page <= 1 ? '/' : `/page/${page}`)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { n } = await params
  const page = parsePageParam(n)
  if (page === null) return {}
  const settings = await getSiteSettings()
  return buildMetadata({
    title: page > 1 ? `Latest articles, page ${page}` : 'Latest articles',
    description: settings.tagline,
    path: pagePath(page),
    siteName: settings.siteTitle,
  })
}

export default async function ArticlesPage({ params }: Props) {
  const { n } = await params
  const page = parsePageParam(n)
  if (page === null) notFound()

  const [result, author] = await Promise.all([listPosts({ page }), getAuthor()])
  const pages = totalPages(result.totalDocs)
  if (page > pages) notFound()
  const statsById = await loadStats(result.items)

  return (
    <PageContent>
      <div className="stack-4">
        <h1 className="page-title">All articles</h1>
        <PostList posts={result.items} author={author} statsById={statsById} headingLevel={2} />
        <PaginationNav page={page} totalPages={pages} hrefFor={pagePath} label="Article pages" />
      </div>
    </PageContent>
  )
}
