import type { PostStatsView } from '@/lib/cal'

const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

/** "Nov 27, 2026" (UTC, stable between server and client). */
export function formatDate(iso: string): string {
  return dateFmt.format(new Date(iso))
}

export function formatCount(n: number): string {
  return n.toLocaleString('en-US')
}

export type StatsById = Record<string, PostStatsView>
