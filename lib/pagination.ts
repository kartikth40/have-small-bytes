/** Listing pagination helpers (Requirements 6.3, 6.5). Pure, no I/O. */

export const PAGE_SIZE = 12

/** Returns the page number for a canonical positive decimal integer, otherwise null. */
export function parsePageParam(raw: string | undefined): number | null {
  if (raw === undefined || !/^[1-9]\d*$/.test(raw)) return null
  const n = Number(raw)
  return Number.isSafeInteger(n) ? n : null
}

/** Number of pages for a total count. Page 1 always exists, even for an empty listing. */
export function totalPages(totalDocs: number): number {
  if (!Number.isFinite(totalDocs) || totalDocs <= 0) return 1
  return Math.max(1, Math.ceil(totalDocs / PAGE_SIZE))
}
