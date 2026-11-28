import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getCategoryBySlug, getCategoryTree, getSiteSettings, listPosts } from '@/lib/cal'
import { breadcrumbLd } from '@/lib/jsonld'
import { buildMetadata } from '@/lib/metadata'
import { totalPages } from '@/lib/pagination'
import { EmptyState } from '@/components/EmptyState'
import { JsonLd } from '@/components/JsonLd'
import { ListingBody } from '@/components/taxonomy/ListingBody'
import { SubcategoryChips } from '@/components/taxonomy/SubcategoryChips'
import { TaxonomyHeader } from '@/components/taxonomy/TaxonomyHeader'
import { TopicsAside } from '@/components/taxonomy/TopicsAside'
import { PageContent } from '@/components/home/PageContent'
import styles from '@/styles/ui/pages/taxonomy.module.scss'

const basePath = (slug: string) => `/category/${encodeURIComponent(slug)}`
const pagePath = (slug: string, page: number) => (page <= 1 ? basePath(slug) : `${basePath(slug)}/page/${page}`)

/** Metadata for `/category/[slug]` and `/category/[slug]/page/[n]`. Page 1 canonical is the base route. */
export async function categoryMetadata(slug: string, page: number): Promise<Metadata> {
  const detail = await getCategoryBySlug(slug)
  if (!detail) return {}
  const [result, settings] = await Promise.all([
    listPosts({ page, categoryIds: detail.descendantIds }),
    getSiteSettings(),
  ])
  const { category } = detail
  return buildMetadata({
    title: page > 1 ? `${category.name}, page ${page}` : category.name,
    description: category.description,
    path: pagePath(slug, page),
    siteName: settings.siteTitle,
    noindex: result.totalDocs === 0,
  })
}

export async function CategoryListing({ slug, page }: { slug: string; page: number }) {
  const detail = await getCategoryBySlug(slug)
  if (!detail) notFound()
  const [result, tree] = await Promise.all([
    listPosts({ page, categoryIds: detail.descendantIds }),
    getCategoryTree(),
  ])
  const pages = totalPages(result.totalDocs)
  if (page > pages) notFound()

  const { category, breadcrumbs } = detail
  const children = tree.find((n) => n.id === category.id)?.children ?? []
  const crumbs = [
    { name: 'Home', href: '/' },
    ...breadcrumbs.map((c) => ({ name: c.name, href: basePath(c.slug) })),
  ]
  const count = result.totalDocs
  const aside = <TopicsAside currentSlug={category.slug} />

  return (
    <div className="page">
      <JsonLd data={breadcrumbLd(crumbs.map((c) => ({ name: c.name, path: c.href })))} />
      <TaxonomyHeader
        crumbs={crumbs}
        title={category.name}
        description={category.description}
        meta={`${count} ${count === 1 ? 'article' : 'articles'}`}
        category={{ color: category.color, slug: category.slug, icon: category.icon }}
      >
        <SubcategoryChips items={children} />
      </TaxonomyHeader>
      <div className={styles.body}>
        {count === 0 ? (
          <PageContent aside={aside}>
            <EmptyState
              message={`No articles in ${category.name} yet`}
              linkHref="/"
              linkLabel="Browse all articles"
            />
          </PageContent>
        ) : (
          <ListingBody
            posts={result.items}
            page={page}
            totalPages={pages}
            hrefFor={(n) => pagePath(slug, n)}
            label={`${category.name} pages`}
            aside={aside}
          />
        )}
      </div>
    </div>
  )
}
