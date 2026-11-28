/**
 * Homepage data (Requirements 2.16, 2.17, 6.1, 6.2). Composition rules live in lib/homeBuilder.ts.
 * Reads use `overrideAccess: false`, so unpublished curated picks never come back and are dropped.
 *
 * Server-only module.
 */
import 'server-only'

import config from '@payload-config'
import { getPayload } from 'payload'

import { descendantIds } from '../categoryTree'
import { buildSections, composeStories, SECONDARY_MAX, SECTION_POSTS_MAX, type HomeStory } from '../homeBuilder'

import { readAllCategories } from './categories'
import { cached } from './cache'
import { findCardRows, findCardRowsByIds, type CardRow } from './cards'
import type { HomeView, PostCard } from './types'

const HOME_REVALIDATE_SECONDS = 3600

type Story = HomeStory & { card: PostCard }

const toStory = (row: CardRow): Story => ({
  id: row.card.id,
  publishedAt: row.card.publishedAt,
  featured: row.featured,
  card: row.card,
})

const refId = (v: unknown): string | null => {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'object') {
    const id = (v as { id?: unknown }).id
    return id === undefined || id === null ? null : String(id)
  }
  return String(v)
}

export async function getHome(): Promise<HomeView> {
  const read = cached(
    ['cal', 'home'],
    ['home', 'posts', 'categories'],
    async (): Promise<HomeView> => {
      const payload = await getPayload({ config })

      const curation = (await payload.findGlobal({
        slug: 'home-curation',
        depth: 0,
        overrideAccess: false,
      })) as unknown as { lead?: unknown; secondary?: unknown[] | null }
      const pickIds = [refId(curation.lead), ...(curation.secondary ?? []).map(refId)].filter(
        (id): id is string => id !== null,
      )

      const categories = await readAllCategories()
      const topLevelIds = categories.filter((c) => c.parentId === null).map((c) => c.id)

      const [picked, newest, newestFeatured] = await Promise.all([
        findCardRowsByIds(pickIds),
        // Pool for the fallback: lead + up to 4 secondary need the 5 newest.
        findCardRows({ limit: SECONDARY_MAX + 1 }),
        findCardRows({ where: { featured: { equals: true } }, limit: 1 }),
      ])
      const perCategory = await Promise.all(
        topLevelIds.map((id) =>
          findCardRows({
            where: { category: { in: descendantIds(categories, id) } },
            limit: SECTION_POSTS_MAX,
          }),
        ),
      )

      const pool = new Map<string, Story>()
      for (const row of [...picked, ...newest.rows, ...newestFeatured.rows]) {
        if (!pool.has(row.card.id)) pool.set(row.card.id, toStory(row))
      }
      const { lead, secondary } = composeStories(pickIds, [...pool.values()])

      const postsByCategory = new Map<string, PostCard[]>()
      topLevelIds.forEach((id, i) => {
        postsByCategory.set(id, perCategory[i]?.rows.map((r) => r.card) ?? [])
      })
      const sections = buildSections(categories, postsByCategory)

      return {
        lead: lead?.card ?? null,
        secondary: secondary.map((s) => s.card),
        sections,
      }
    },
    HOME_REVALIDATE_SECONDS,
  )
  return read()
}
