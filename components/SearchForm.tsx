import styles from '@/styles/ui/pages/taxonomy.module.scss'

export type SearchFormProps = {
  defaultValue?: string
  /** Pass `SEARCH_MAX_LENGTH` from `@/lib/cal`. */
  maxLength?: number
  autoFocus?: boolean
}

/** GET form to /search, styled like a command palette field. Works without JavaScript. */
export function SearchForm({ defaultValue = '', maxLength = 200, autoFocus = false }: SearchFormProps) {
  return (
    <form className={styles.searchForm} action="/search" method="get" role="search">
      <label htmlFor="search-q" className="visually-hidden">
        Search articles
      </label>
      <div className={styles.searchBox}>
        <svg
          className={styles.searchIcon}
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          id="search-q"
          className={styles.searchInput}
          type="search"
          name="q"
          defaultValue={defaultValue}
          maxLength={maxLength}
          placeholder="Search articles"
          aria-describedby="search-q-hint"
          autoComplete="off"
          autoFocus={autoFocus}
        />
        <kbd className={`kbd ${styles.searchKbd}`} aria-hidden="true">
          /
        </kbd>
        <button type="submit" className="btn btn--primary btn--sm">
          Search
        </button>
      </div>
      <p id="search-q-hint" className="hint">
        Searches titles and excerpts of published articles.
      </p>
    </form>
  )
}
