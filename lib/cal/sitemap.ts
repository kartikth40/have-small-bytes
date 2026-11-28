/**
 * Sitemap data reader (Requirements 1.9, 7.7, 7.8, 7.9).
 * - Articles, categories and tags are read 500 per page through the Local API (`overrideAccess: false`).
 * - Category and tag article counts come from one grouped SQL query each. They filter
 *   `_status = 'published'` themselves because raw SQL bypasses access control.
 * - Any error propagates, so Next answers 500 and no partial sitemap is served. `unstable_cache`
 *   does not store a thrown error.
 *
 * Server-only module.
 */
import 'server-only'

import config from '@payload-config'
import { getPayload } from 'payload'

import { breadcrumbs, type TreeCategory } from '../categoryTree'
import { MIN_TAG_ARTICLES } from '../sitemap'

import { cached } from './cache'
import { NOT_DEMO } from './cards'
import { toIso } from './dto'
import { getSql } from './sql'
import type { SitemapData, SitemapEntry } from './types'

export const SITEMAP_PAGE_SIZE = 500
const SITEMAP_REVALIDATE_SECONDS = 3600

type Slugged = { id: number | string; slug: string; updatedAt?: string | null; parent?: unknown }

const idOf = (v: unknown): string | null => {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'object') {
    const id = (v as { id?: unknown }).id
    return id === undefined || id === null ? null : String(id)
  }
  return String(v)
}

async function readAllPages(collection: 'posts' | 'categories' | 'tags'): Promise<Slugged[]> {
  const payload = await getPayload({ config })
  const select =
    collection === 'posts'
      ? { slug: true, updatedAt: true }
      : collection === 'categories'
        ? { slug: true, parent: true }
        : { slug: true }
  const docs: Slugged[] = []
  let page = 1
  for (;;) {
    // The args object is cast because `collection` and `select` are unions here; the call shape is the same for all three.
    const result = (await payload.find({
      collection,
      limit: SITEMAP_PAGE_SIZE,
      page,
      depth: 0,
      sort: 'id',
      select,
      overrideAccess: false,
      // Demo articles never go into the sitemap, even while SHOW_DEMO_POSTS shows them on the site.
      ...(collection === 'posts' ? { draft: false, where: NOT_DEMO } : {}),
    } as never)) as unknown as { docs: Slugged[]; hasNextPage: boolean }
    docs.push(...result.docs)
    if (!result.hasNextPage) break
    page += 1
  }
  return docs
}

type GroupRow = { id: number | string; n: number; last: Date | string | null }

const CATEGORY_COUNTS_SQL = `SELECT category_id AS id, count(*)::int AS n, max(updated_at) AS last
FROM posts
WHERE _status = 'published' AND category_id IS NOT NULL AND demo IS NOT TRUE
GROUP BY category_id`

const TAG_COUNTS_SQL = `SELECT r.tags_id AS id, count(*)::int AS n, max(p.updated_at) AS last
FROM posts_rels r
JOIN posts p ON p.id = r.parent_id
WHERE r.path = 'tags' AND r.tags_id IS NOT NULL AND p._status = 'published' AND p.demo IS NOT TRUE
GROUP BY r.tags_id
HAVING count(*) >= ${MIN_TAG_ARTICLES}`

const laterOf = (a: string | null | undefined, b: string | null): string | null =>
  a === undefined || a === null ? b : b === null ? a : a >= b ? a : b

/** Published articles, categories with published articles (self or descendants), tags with at least 2. */
export async function listPublishedForSitemap(): Promise<SitemapData> {
  const read = cached(
    ['cal', 'sitemap'],
    ['sitemap', 'posts', 'categories', 'tags'],
    async (): Promise<SitemapData> => {
      const sql = await getSql()
      const [posts, categoryDocs, tagDocs, categoryRows, tagRows] = await Promise.all([
        readAllPages('posts'),
        readAllPages('categories'),
        readAllPages('tags'),
        sql.query<GroupRow>(CATEGORY_COUNTS_SQL),
        sql.query<GroupRow>(TAG_COUNTS_SQL),
      ])

      const postEntries: SitemapEntry[] = posts.map((p) => ({ slug: p.slug, lastModified: toIso(p.updatedAt) }))

      const tree: (TreeCategory & { slug: string })[] = categoryDocs.map((c) => ({
        id: String(c.id),
        slug: c.slug,
        parentId: idOf(c.parent),
      }))
      const lastByCategory = new Map<string, string | null>()
      for (const row of categoryRows.rows) {
        if (row.n < 1) continue
        const last = toIso(row.last)
        for (const node of breadcrumbs(tree, String(row.id))) {
          lastByCategory.set(node.id, laterOf(lastByCategory.get(node.id), last))
        }
      }
      const categoryEntries: SitemapEntry[] = tree
        .filter((c) => lastByCategory.has(c.id))
        .map((c) => ({ slug: c.slug, lastModified: lastByCategory.get(c.id) ?? null }))

      const tagLast = new Map<string, string | null>()
      for (const row of tagRows.rows) tagLast.set(String(row.id), toIso(row.last))
      const tagEntries: SitemapEntry[] = tagDocs
        .filter((t) => tagLast.has(String(t.id)))
        .map((t) => ({ slug: t.slug, lastModified: tagLast.get(String(t.id)) ?? null }))

      return { posts: postEntries, categories: categoryEntries, tags: tagEntries }
    },
    SITEMAP_REVALIDATE_SECONDS,
  )
  return read()
}
