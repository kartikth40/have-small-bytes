/**
 * Full-text search (Requirements 6.12, 6.13, 6.14). Uses the generated `posts.search_tsv` column
 * and `websearch_to_tsquery('english', $1)` (D-11), which never throws on user syntax.
 * All values are bind parameters. Raw SQL bypasses collection access, so the query filters
 * `_status = 'published'` itself and the rows are then loaded again through the access-checked
 * Local API and the DTO mapper.
 *
 * Results are not cached: the key space (free-text queries) is unbounded.
 *
 * Server-only module.
 */
import 'server-only'

import { config } from '../config'

import { findCardRowsByIds, PAGE_SIZE, safePage } from './cards'
import { getSql } from './sql'
import type { Page, PostCard } from './types'

// Demo articles follow SHOW_DEMO_POSTS like every other public read (raw SQL skips access rules).
const DEMO_FILTER = config.showDemoPosts ? '' : ' AND p.demo IS NOT TRUE'

export const SEARCH_MAX_LENGTH = 200

/** Trims, then truncates to 200 characters (by code point). Returns '' for a blank query. */
export function normaliseQuery(raw: string): string {
  const trimmed = raw.trim()
  const chars = Array.from(trimmed)
  return chars.length > SEARCH_MAX_LENGTH ? chars.slice(0, SEARCH_MAX_LENGTH).join('').trim() : trimmed
}

const SEARCH_SQL = `SELECT p.id AS id, ts_rank_cd(p.search_tsv, q) AS rank
FROM posts p, websearch_to_tsquery('english', $1) AS q
WHERE p._status = 'published' AND p.search_tsv @@ q${DEMO_FILTER}
ORDER BY rank DESC, p.published_at DESC NULLS LAST, p.id DESC
LIMIT ${PAGE_SIZE} OFFSET $2`

const COUNT_SQL = `SELECT count(*)::int AS total
FROM posts p, websearch_to_tsquery('english', $1) AS q
WHERE p._status = 'published' AND p.search_tsv @@ q${DEMO_FILTER}`

export async function searchPosts(q: string, page: number): Promise<Page<PostCard>> {
  const safe = safePage(page)
  const query = normaliseQuery(q)
  if (query === '') return { items: [], page: safe, totalPages: 1, totalDocs: 0 }

  const sql = await getSql()
  const offset = (safe - 1) * PAGE_SIZE
  const [idRows, countRows] = await Promise.all([
    sql.query<{ id: number | string }>(SEARCH_SQL, [query, offset]),
    sql.query<{ total: number }>(COUNT_SQL, [query]),
  ])

  const totalDocs = countRows.rows[0]?.total ?? 0
  const rows = await findCardRowsByIds(idRows.rows.map((r) => String(r.id)))
  return {
    items: rows.map((r) => r.card),
    page: safe,
    totalPages: Math.max(1, Math.ceil(totalDocs / PAGE_SIZE)),
    totalDocs,
  }
}
