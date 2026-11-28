import type { Metadata } from 'next'
import Link from 'next/link'
import { getAuthor, getCategoryTree, getHome, getSiteSettings, listPosts } from '@/lib/cal'
import { BRAND } from '@/lib/brand'
import { websiteLd } from '@/lib/jsonld'
import { buildMetadata } from '@/lib/metadata'
import { totalPages } from '@/lib/pagination'
import { EmptyState } from '@/components/EmptyState'
import { FeaturedPosts } from '@/components/home/FeaturedPosts'
import { loadStats } from '@/components/home/loadStats'
import { PopularWidget, SubscribeWidget, TopicsWidget } from '@/components/home/PageContent'
import { JsonLd } from '@/components/JsonLd'
import { PaginationNav } from '@/components/PaginationNav'
import { PostList } from '@/components/PostList'
import { CategoryDot } from '@/components/ui/CategoryDot'
import styles from '@/styles/ui/pages/home.module.scss'

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings()
  return buildMetadata({
    title: settings.siteTitle,
    description: settings.tagline,
    path: '/',
    image: settings.defaultOgImage,
    siteName: settings.siteTitle,
  })
}

const pagePath = (page: number) => (page <= 1 ? '/' : `/page/${page}`)

export default async function HomePage() {
  const [home, settings, author, result, tree] = await Promise.all([
    getHome(),
    getSiteSettings(),
    getAuthor(),
    listPosts({ page: 1 }),
    getCategoryTree(),
  ])
  const featured = [...(home.lead ? [home.lead] : []), ...home.secondary].slice(0, 4)
  const sections = home.sections.filter((s) => s.posts.length > 0)
  const statsById = await loadStats([...featured, ...sections.flatMap((s) => s.posts), ...result.items])
  const pages = totalPages(result.totalDocs)

  return (
    <>
      <JsonLd data={websiteLd({ siteName: settings.siteTitle, description: settings.tagline })} />
      {/* data-layout="home": base.scss drops the footer's top margin so the panel meets the footer. */}
      <div className={`page ${styles.homeLayout}`} data-layout="home">
      <div className={`${styles.homeMain} stack-8`}>
        <header className={styles.intro}>
          <h1 className="page-title">{BRAND.tagline}</h1>
          <p className="page-lede">{settings.tagline ?? BRAND.description}</p>
          {/* One compact, sideways-scrolling line of topics below 1024 px; wider screens show the side panel. */}
          {tree.length > 0 ? (
            <nav className={styles.topics} aria-label="Topics">
              <ul>
                {tree.map((cat) => (
                  <li key={cat.id}>
                    <Link href={`/category/${cat.slug}`} className={styles.topicItem} title={cat.name}>
                      <CategoryDot color={cat.color} slug={cat.slug} icon={cat.icon} size={12} />
                      {cat.shortName ?? cat.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
        </header>

        <FeaturedPosts posts={featured} author={author} statsById={statsById} />

        {sections.map(({ category, posts }) => (
          <section key={category.id} aria-labelledby={`home-cat-${category.slug}`} className="stack-2">
            <div className="section-header">
              <h2 id={`home-cat-${category.slug}`} className={styles.sectionTitle}>
                <CategoryDot color={category.color} slug={category.slug} icon={category.icon} size={16} />
                {category.name}
              </h2>
              <Link href={`/category/${category.slug}`} className={`link ${styles.sectionLink}`}>
                View all <span aria-hidden="true">→</span>
                <span className="visually-hidden"> {category.name} articles</span>
              </Link>
            </div>
            <PostList posts={posts} author={author} statsById={statsById} headingLevel={3} />
          </section>
        ))}

        <section aria-labelledby="home-latest" className="stack-2">
          <div className="section-header">
            <h2 id="home-latest">Latest</h2>
          </div>
          {result.items.length > 0 ? (
            <>
              <PostList posts={result.items} author={author} statsById={statsById} headingLevel={3} />
              <PaginationNav page={1} totalPages={pages} hrefFor={pagePath} label="Article pages" />
            </>
          ) : (
            <EmptyState message="No articles are published yet." linkHref="/search" linkLabel="Search the site" />
          )}
        </section>
      </div>

      {/* Full-height categories panel from 1024 px; its content sticks under the header. */}
      <aside className={styles.panel} aria-label="Sidebar">
        <div className={styles.panelInner}>
          <TopicsWidget compact />
          <PopularWidget
            posts={[...featured, ...sections.flatMap((s) => s.posts), ...result.items]}
            statsById={statsById}
          />
          <SubscribeWidget />
        </div>
      </aside>
      </div>
    </>
  )
}
