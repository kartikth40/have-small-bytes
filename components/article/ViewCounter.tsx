const numberFormat = new Intl.NumberFormat('en-US')

/**
 * View count with an eye icon. Display only: the count comes from the server render and the
 * view itself is recorded by `ViewTracker`.
 */
export function ViewCounter({ views }: { views: number }) {
  return (
    <span className="row gap-1">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        width="14"
        height="14"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
      <span>{numberFormat.format(views)} views</span>
    </span>
  )
}
