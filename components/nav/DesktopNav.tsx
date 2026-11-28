'use client'

import Link from 'next/link'
import { useId } from 'react'
import styles from '@/styles/ui/header.module.scss'
import { TopicsList, isCategoryPath, type NavCategory } from './TopicsList'
import { useDisclosure } from './useDisclosure'

/**
 * Desktop (>= 1024 px) primary navigation: Home plus a "Topics" disclosure whose popover lists every
 * category in columns. Hidden by CSS below 1024 px, where MobileNav takes over.
 * Without JavaScript (no `html.js`), the panel opens on focus-within so links stay reachable.
 */
export function DesktopNav({ categories }: { categories: NavCategory[] }) {
  const { pathname, open, toggle, close, onBlur, rootRef, buttonRef } = useDisclosure()
  const panelId = useId()
  const topicsActive = isCategoryPath(pathname)

  return (
    <nav className={styles.desktopNav} aria-label="Primary">
      <Link href="/" className={styles.navLink} aria-current={pathname === '/' ? 'page' : undefined}>
        Home
      </Link>
      <div ref={rootRef} className={styles.disclosure} data-open={open} onBlur={onBlur}>
        <button
          ref={buttonRef}
          type="button"
          className={`${styles.navLink} ${topicsActive ? styles.navLinkActive : ''}`}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={toggle}
        >
          Topics
          <svg
            className={styles.chevron}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
        <div id={panelId} className={`${styles.panel} ${styles.desktopPanel}`}>
          <TopicsList categories={categories} pathname={pathname} onNavigate={close} />
        </div>
      </div>
    </nav>
  )
}
