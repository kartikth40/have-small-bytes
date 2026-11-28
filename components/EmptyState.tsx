import Link from 'next/link'

import styles from '@/styles/ui/chrome.module.scss'

export type EmptyStateProps = {
  message: string
  linkHref?: string
  linkLabel?: string
}

export function EmptyState({ message, linkHref = '/', linkLabel = 'Back to the home page' }: EmptyStateProps) {
  return (
    <div className="empty">
      <p className={styles.emptyMessage}>{message}</p>
      <Link className={styles.emptyLink} href={linkHref}>
        {linkLabel} <span aria-hidden="true">→</span>
      </Link>
    </div>
  )
}
