import Link from 'next/link'
import styles from '@/styles/ui/chrome.module.scss'

/** Clean 404: big code, one line, and two ways out. */
export default function NotFound() {
  return (
    <div className={`page ${styles.notFound}`}>
      <p className={styles.notFoundCode} aria-hidden="true">
        404
      </p>
      <h1 className={styles.notFoundTitle}>Page not found</h1>
      <p className={styles.notFoundText}>This page does not exist or has moved.</p>
      <div className={styles.notFoundActions}>
        <Link href="/" className="btn btn--primary">
          Home
        </Link>
        <Link href="/search" className="btn btn--secondary">
          Search
        </Link>
      </div>
    </div>
  )
}
