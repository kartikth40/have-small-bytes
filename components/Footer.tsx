import Link from 'next/link'
import { getAuthor, getCategoryTree, type CategoryNode } from '@/lib/cal'
import { BRAND } from '@/lib/brand'
import styles from '@/styles/ui/footer.module.scss'
import { getSupportUrl } from './support/SupportCard'
import { SupportLink } from './support/SupportLink'
import { CategoryDot } from './ui/CategoryDot'

/**
 * Compact footer: monogram and name, tagline, category links with their colour dots, Search and RSS,
 * and the copyright line (linking to the author's website when one is set).
 */
export async function Footer() {
  let website: string | undefined
  try {
    website = (await getAuthor()).website
  } catch {
    // The footer must never take the page down; fall back to the home page.
    website = undefined
  }

  let tree: CategoryNode[] = []
  try {
    tree = await getCategoryTree()
  } catch {
    tree = []
  }

  const supportUrl = await getSupportUrl('footer')

  const year = new Date().getFullYear()
  const copy = `© ${year} ${BRAND.author}`

  return (
    <footer className={styles.footer}>
      <div className={`page ${styles.inner}`}>
        <nav className={styles.top} aria-label="Footer">
          <div>
            <Link href="/" className={styles.brand}>
              {/* eslint-disable-next-line @next/next/no-img-element -- small local logo, no optimizer */}
              <img src={BRAND.logo} width={24} height={24} alt="" className={styles.mark} />
              {BRAND.name}
            </Link>
            <p className={styles.tagline}>{BRAND.tagline}</p>
          </div>

          <div>
            <h2 className={styles.heading}>Topics</h2>
            <ul className={`${styles.list} ${styles.topics}`}>
              {tree.map((category) => (
                <li key={category.id}>
                  <Link href={`/category/${category.slug}`} className={styles.link}>
                    <CategoryDot color={category.color} slug={category.slug} icon={category.icon} />
                    {category.shortName ?? category.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className={styles.heading}>More</h2>
            <ul className={styles.list}>
              <li>
                <Link href="/search" className={styles.link}>
                  Search
                </Link>
              </li>
              <li>
                <a href="/feed.xml" className={styles.link}>
                  RSS
                </a>
              </li>
              {supportUrl ? (
                <li>
                  <SupportLink url={supportUrl} location="footer" className={styles.link}>
                    Buy me a coffee
                  </SupportLink>
                </li>
              ) : null}
            </ul>
          </div>
        </nav>

        <div className={styles.bottom}>
          {website ? (
            <a href={website} rel="noopener noreferrer" target="_blank" className={styles.copy}>
              {copy}
            </a>
          ) : (
            <Link href="/" className={styles.copy}>
              {copy}
            </Link>
          )}
        </div>
      </div>
    </footer>
  )
}
