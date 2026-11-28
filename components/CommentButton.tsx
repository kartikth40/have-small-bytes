'use client'

export type CommentButtonProps = {
  /** Number of comments, from the server render. */
  count: number
  showCount?: boolean
}

/** Compact comment icon button with count. Scrolls to the `#comments` section of the article page. */
export function CommentButton({ count, showCount = true }: CommentButtonProps) {
  function scrollToComments() {
    const target = document.getElementById('comments')
    if (!target) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }

  return (
    <button
      type="button"
      className="fb-btn"
      data-feedback-btn=""
      aria-label={`Go to comments (${count})`}
      onClick={scrollToComments}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.3c-1.3 0-2.5-.3-3.6-.7L3.5 20.5l1.5-4.6A8 8 0 0 1 4 11.5 8.4 8.4 0 0 1 12.5 3.2 8.4 8.4 0 0 1 21 11.5z" />
      </svg>
      {showCount ? <span className="fb-btn__count">{count}</span> : null}
    </button>
  )
}
