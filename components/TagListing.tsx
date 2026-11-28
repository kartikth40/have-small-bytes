import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getSiteSettings, getTagBySlug, listPosts } from '@/lib/cal'
import { breadcrumbLd } from '@/lib/jsonld'
import { buildMetadata } from '@/lib/metadata'
import { totalPages } from '@/lib/pagination'
import { EmptyState } from '@/components/EmptyState'
import { JsonLd } from '@/components/JsonLd'
import { PageContent } from '@/components/home/PageContent'
import { ListingBody } from '@/components/taxonomy/ListingBody'
import { TaxonomyHeader } from '@/components/taxonomy/TaxonomyHeader'
import { TopicsAside } from '@/components/taxonomy/TopicsAside'
import styles from '@/styles/ui/pages/taxonomy.module.scss'

/** A tag with fewer than two published articles is noindex (1.9). */
const MIN_INDEXABLE_ARTICLES = 2

const basePath = (slug: string) => `/tag/${encodeURIComponent(slug)}`
const pagePath = (slug: string, page: number) => (page <= 1 ? basePath(slug) : `${basePath(slug)}/page/${page}`)

/** Metadata for `/tag/[slug]` and `/tag/[slug]/page/[n]`. */
export async function tagMetadata(slug: string, page: number): Promise<Metadata> {
  const [tag, settings] = await Promise.all([getTagBySlug(slug), getSiteSettings()])
  if (!tag) return {}
  return buildMetadata({
    title: page > 1 ? `${tag.name}, page ${page}` : tag.name,
    description: tag.description,
    path: pagePath(slug, page),
    siteName: settings.siteTitle,
    noindex: tag.publishedCount < MIN_INDEXABLE_ARTICLES,
  })
}

export async function TagListing({ slug, page }: { slug: string; page: number }) {
  const tag = await getTagBySlug(slug)
  if (!tag) notFound()
  const result = await listPosts({ page, tagId: tag.id })
  const pages = totalPages(result.totalDocs)
  if (page > pages) notFound()

  const crumbs = [
    { name: 'Home', href: '/' },
    { name: `#${tag.name}`, href: basePath(slug) },
  ]
  const count = result.totalDocs
  const aside = <TopicsAside />

  return (
    <div className="page">
      <JsonLd data={breadcrumbLd(crumbs.map((c) => ({ name: c.name, path: c.href })))} />
      <TaxonomyHeader
        crumbs={crumbs}
        eyebrow="Tag"
        title={`#${tag.name}`}
        description={tag.description}
        meta={`${count} ${count === 1 ? 'article' : 'articles'}`}
      />
      <div className={styles.body}>
        {count === 0 ? (
          <PageContent aside={aside}>
            <EmptyState message="No articles are published with this tag yet." linkHref="/" linkLabel="Browse all articles" />
          </PageContent>
        ) : (
          <ListingBody
            posts={result.items}
            page={page}
            totalPages={pages}
            hrefFor={(n) => pagePath(slug, n)}
            label={`${tag.name} pages`}
            aside={aside}
          />
        )}
      </div>
    </div>
  )
}
