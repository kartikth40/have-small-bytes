'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { useRef, type KeyboardEvent } from 'react'
import styles from '@/styles/ui/header.module.scss'

const SEARCH_MAX_LENGTH = 200

const MagnifierIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
    focusable="false"
  >
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
)

/**
 * Command-bar search field for the header: a plain GET form to /search, so typing and Enter work
 * without JavaScript. Escape clears and blurs. Below 768 px only a magnifier button shows; it
 * focuses the field, which then expands over the header (CSS `:focus-within`, no state needed).
 * The `/` hint hides itself in CSS while the field has focus or text.
 */
export function HeaderSearch({ defaultValue = '' }: { defaultValue?: string }) {
  const inputRef = useRef<HTMLInputElement>(null)

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Escape') return
    event.currentTarget.value = ''
    event.currentTarget.blur()
  }

  return (
    <form className={styles.search} role="search" action="/search" method="get">
      <label className={styles.searchField}>
        <span className={styles.searchIcon}>
          <MagnifierIcon />
        </span>
        <input
          ref={inputRef}
          data-header-search=""
          className={styles.searchInput}
          type="search"
          name="q"
          defaultValue={defaultValue}
          maxLength={SEARCH_MAX_LENGTH}
          placeholder="Search articles…"
          aria-label="Search articles"
          aria-keyshortcuts="/"
          enterKeyHint="search"
          autoComplete="off"
          onKeyDown={onKeyDown}
        />
        <kbd className={`kbd ${styles.searchKbd}`} aria-hidden="true">
          /
        </kbd>
      </label>
      <button type="button" className={styles.searchOpen} aria-label="Search" onClick={() => inputRef.current?.focus()}>
        <MagnifierIcon />
      </button>
    </form>
  )
}

/**
 * Prefills the field with the current `q` on /search. The key remounts the form when that value
 * changes (and clears it again after leaving /search), so no effect or state is needed.
 * Must sit inside <Suspense> (useSearchParams).
 */
export function HeaderSearchWithQuery() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const query = pathname === '/search' ? (searchParams.get('q') ?? '') : ''
  return <HeaderSearch key={query} defaultValue={query} />
}
