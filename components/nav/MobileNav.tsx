'use client'

import Link from 'next/link'
import { useId } from 'react'
import styles from '@/styles/ui/header.module.scss'
import { TopicsList, type NavCategory } from './TopicsList'
import { useDisclosure } from './useDisclosure'

/**
 * Tablet/mobile (< 1024 px) menu: an icon button that opens a full-width drawer under the header
 * with Home, the categories and "All articles". Hidden by CSS from 1024 px up, where DesktopNav
 * takes over. Body scroll is locked with CSS only (`:has`), never with JavaScript.
 */
export function MobileNav({ categories }: { categories: NavCategory[] }) {
  const { pathname, open, toggle, close, onBlur, rootRef, buttonRef } = useDisclosure()
  const panelId = useId()

  return (
    <div ref={rootRef} className={`${styles.disclosure} ${styles.mobileRoot}`} data-open={open} onBlur={onBlur}>
      <button
        ref={buttonRef}
        type="button"
        className="icon-btn"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={toggle}
      >
        <span className="visually-hidden">Menu</span>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
          focusable="false"
        >
          {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
      </button>
      <nav id={panelId} className={`${styles.panel} ${styles.drawer}`} aria-label="Primary menu">
        <Link href="/" className={styles.homeLink} aria-current={pathname === '/' ? 'page' : undefined} onClick={close}>
          Home
        </Link>
        <TopicsList categories={categories} pathname={pathname} onNavigate={close} />
      </nav>
    </div>
  )
}
