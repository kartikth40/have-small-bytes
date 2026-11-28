/**
 * Category readers of the Content_Access_Layer (Requirements 1.5, 1.6, 6.6, 6.9).
 * Public reads use `overrideAccess: false`. Tags match `planRevalidation` in ./revalidate.ts.
 *
 * Server-only module.
 */
import 'server-only'

import config from '@payload-config'
import { getPayload } from 'payload'

import { breadcrumbs, childrenOf, descendantIds, sortCategories, topLevel } from '../categoryTree'

import { cached } from './cache'
import { toCategoryView, type CategoryInput } from './dto'
import type { CategoryDetail, CategoryNode, CategoryView } from './types'

const CATEGORY_REVALIDATE_SECONDS = 3600

/** Uncached read of every category, sorted by `order`. Used inside other cached readers. */
export async function readAllCategories(): Promise<CategoryView[]> {
  const payload = await getPayload({ config })
  const result = await payload.find({
    collection: 'categories',
    limit: 0,
    pagination: false,
    depth: 0,
    sort: 'order',
    overrideAccess: false,
  })
  const views = result.docs
    .map((doc) => toCategoryView(doc as unknown as CategoryInput))
    .filter((c): c is CategoryView => c !== null)
  return sortCategories(views)
}

/** Navigation tree: primary categories with their direct children (maximum depth 2). */
export async function getCategoryTree(): Promise<CategoryNode[]> {
  const read = cached(
    ['cal', 'category-tree'],
    ['categories'],
    async (): Promise<CategoryNode[]> => {
      const all = await readAllCategories()
      return topLevel(all).map((category) => ({ ...category, children: childrenOf(all, category.id) }))
    },
    CATEGORY_REVALIDATE_SECONDS,
  )
  return read()
}

/** Any-depth lookup by slug. `descendantIds` holds the category id first, then its children. */
export async function getCategoryBySlug(slug: string): Promise<CategoryDetail | null> {
  const read = cached(
    ['cal', 'category', slug],
    ['categories', `category:${slug}`],
    async (): Promise<CategoryDetail | null> => {
      const all = await readAllCategories()
      const category = all.find((c) => c.slug === slug)
      if (!category) return null
      return {
        category,
        breadcrumbs: breadcrumbs(all, category.id),
        descendantIds: descendantIds(all, category.id),
      }
    },
    CATEGORY_REVALIDATE_SECONDS,
  )
  return read()
}
