import Link from 'next/link'

import styles from '@/styles/ui/pages/pagination.module.scss'

export type PaginationNavProps = {
  page: number
  totalPages: number
  /** Href for a page number. Page 1 must map to the base route. */
  hrefFor: (page: number) => string
  label?: string
}

/**
 * Compact "← Newer · Page 2 of 5 · Older →" with numbered page links, all server links.
 * Renders nothing for a single page.
 */
export function PaginationNav({ page, totalPages, hrefFor, label = 'Pagination' }: PaginationNavProps) {
  if (totalPages <= 1) return null

  const numbers = new Set<number>([1, totalPages])
  for (let n = page - 1; n <= page + 1; n++) if (n >= 1 && n <= totalPages) numbers.add(n)
  const sorted = [...numbers].sort((a, b) => a - b)

  const items: Array<number | 'gap'> = []
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1]! > 1) items.push('gap')
    items.push(n)
  })

  return (
    <nav className={styles.nav} aria-label={label}>
      {page > 1 ? (
        <Link className={styles.step} href={hrefFor(page - 1)} rel="prev">
          <span aria-hidden="true">←</span> Newer
        </Link>
      ) : (
        <span className={`${styles.step} ${styles.disabled}`} aria-hidden="true">
          ← Newer
        </span>
      )}
      <p className={styles.status}>
        Page {page} of {totalPages}
      </p>
      {page < totalPages ? (
        <Link className={styles.step} href={hrefFor(page + 1)} rel="next">
          Older <span aria-hidden="true">→</span>
        </Link>
      ) : (
        <span className={`${styles.step} ${styles.disabled}`} aria-hidden="true">
          Older →
        </span>
      )}
      <ul className={styles.pages}>
        {items.map((item, i) =>
          item === 'gap' ? (
            <li key={`gap-${i}`} aria-hidden="true">
              <span>…</span>
            </li>
          ) : (
            <li key={item}>
              {item === page ? (
                <span className={styles.current} aria-current="page" aria-label={`Page ${item}`}>
                  {item}
                </span>
              ) : (
                <Link href={hrefFor(item)} aria-label={`Page ${item}`}>
                  {item}
                </Link>
              )}
            </li>
          ),
        )}
      </ul>
    </nav>
  )
}
