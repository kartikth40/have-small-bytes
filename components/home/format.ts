const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

/** "Nov 27, 2026" (UTC, stable between server and client). */
export function formatDate(iso: string): string {
  return dateFmt.format(new Date(iso))
}

export function formatCount(n: number): string {
  return n.toLocaleString('en-US')
}

const compactFmt = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })

/** "950", "1.2K", "3.4M": short counts for the card stats. */
export function formatCompact(n: number): string {
  return n < 1000 ? String(n) : compactFmt.format(n)
}

/**
 * Counts shown on post cards. `likes` / `comments` are null when that feature is switched off,
 * so the card leaves the icon out.
 */
export type CardStats = { views: number; likes: number | null; comments: number | null }

export type StatsById = Record<string, CardStats>
