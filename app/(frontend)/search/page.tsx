import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getCategoryTree, normaliseQuery, searchPosts, SEARCH_MAX_LENGTH } from '@/lib/cal'
import { buildMetadata } from '@/lib/metadata'
import { parsePageParam, totalPages } from '@/lib/pagination'
import { SearchForm } from '@/components/SearchForm'
import { ListingBody } from '@/components/taxonomy/ListingBody'
import { CategoryBadge } from '@/components/ui/CategoryBadge'
import { TopicsAside } from '@/components/taxonomy/TopicsAside'
import styles from '@/styles/ui/pages/taxonomy.module.scss'

type Props = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

/** Search results are never indexed (6.12 to 6.14); the canonical URL has no query string. */
export async function generateMetadata(): Promise<Metadata> {
  return buildMetadata({ title: 'Search', path: '/search', noindex: true })
}

export default async function SearchPage({ searchParams }: Props) {
  const sp = await searchParams
  const q = normaliseQuery(first(sp.q) ?? '')

  if (q === '') {
    return (
      <div className="page page--narrow">
        <h1 className="visually-hidden">Search</h1>
        <SearchForm maxLength={SEARCH_MAX_LENGTH} autoFocus />
      </div>
    )
  }

  const rawPage = first(sp.page)
  const page = rawPage === undefined ? 1 : parsePageParam(rawPage)
  if (page === null) notFound()

  const result = await searchPosts(q, page)
  const pages = totalPages(result.totalDocs)
  if (page > pages) notFound()

  const hrefFor = (n: number) => `/search?q=${encodeURIComponent(q)}${n > 1 ? `&page=${n}` : ''}`
  const categories = result.totalDocs === 0 ? await getCategoryTree() : []

  return (
    <div className="page">
      <h1 className="visually-hidden">Search</h1>
      <SearchForm defaultValue={q} maxLength={SEARCH_MAX_LENGTH} />
      {result.totalDocs === 0 ? (
        <section className={`empty ${styles.noResults}`} aria-labelledby="search-empty-title">
          <h2 id="search-empty-title" className={styles.noResultsTitle}>
            No results for &ldquo;{q}&rdquo;
          </h2>
          <p className={styles.noResultsText}>
            Check the spelling, try fewer or more general words, or browse a topic instead.
          </p>
          {categories.length > 0 ? (
            <ul className={styles.subList}>
              {categories.map((c) => (
                <li key={c.id}>
                  <CategoryBadge category={{ name: c.shortName ?? c.name, slug: c.slug, color: c.color, icon: c.icon }} size="md" />
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : (
        <>
          <p className={styles.status} role="status">
            {result.totalDocs} {result.totalDocs === 1 ? 'result' : 'results'} for &ldquo;{q}&rdquo;
          </p>
          <ListingBody
            posts={result.items}
            page={page}
            totalPages={pages}
            hrefFor={hrefFor}
            label="Search result pages"
            aside={<TopicsAside />}
          />
        </>
      )}
    </div>
  )
}
