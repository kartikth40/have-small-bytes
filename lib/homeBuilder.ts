/**
 * Homepage composition (Requirements 2.16, 2.17, 6.1). Pure, no Payload imports.
 *
 * Stories: the curated picks (lead first, then secondary, in configured order) are filtered to
 * the published ones. The first remaining pick is the lead, the next up to 4 are secondary.
 * When no pick is published, the lead is the newest featured article (else the newest article)
 * and the secondary stories are the next newest, up to 4.
 *
 * Sections: one per top-level category that has at least one article, each with the 6 newest.
 */
import { topLevel, type OrderedCategory } from './categoryTree'

export const SECONDARY_MAX = 4
export const SECTION_POSTS_MAX = 6

export type HomeStory = {
  id: string
  publishedAt: string | null
  featured?: boolean
}

const time = (iso: string | null): number => {
  if (iso === null) return Number.NEGATIVE_INFINITY
  const t = Date.parse(iso)
  return Number.isNaN(t) ? Number.NEGATIVE_INFINITY : t
}

/** Newest first. Ties are broken by id descending so the order is total. */
export function sortNewestFirst<T extends { id: string; publishedAt: string | null }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    const diff = time(b.publishedAt) - time(a.publishedAt)
    if (diff !== 0 && !Number.isNaN(diff)) return diff
    return a.id === b.id ? 0 : a.id < b.id ? 1 : -1
  })
}

/**
 * @param pickIds curated ids in order: the lead (if set) followed by the secondary picks
 * @param published every published article the caller knows about. Picks missing from it count as unpublished.
 */
export function composeStories<T extends HomeStory>(
  pickIds: readonly string[],
  published: readonly T[],
): { lead: T | null; secondary: T[] } {
  const byId = new Map<string, T>()
  for (const story of published) if (!byId.has(story.id)) byId.set(story.id, story)

  const picks: T[] = []
  const seen = new Set<string>()
  for (const id of pickIds) {
    if (seen.has(id)) continue
    seen.add(id)
    const story = byId.get(id)
    if (story) picks.push(story)
  }

  if (picks.length > 0) {
    return { lead: picks[0] as T, secondary: picks.slice(1, 1 + SECONDARY_MAX) }
  }

  const newest = sortNewestFirst([...byId.values()])
  const lead = newest.find((s) => s.featured === true) ?? newest[0] ?? null
  if (!lead) return { lead: null, secondary: [] }
  return { lead, secondary: newest.filter((s) => s.id !== lead.id).slice(0, SECONDARY_MAX) }
}

/**
 * One section per top-level category that has at least one article.
 * `postsByCategory` maps a top-level category id to the articles in it and its children.
 */
export function buildSections<C extends OrderedCategory, P extends { id: string; publishedAt: string | null }>(
  categories: readonly C[],
  postsByCategory: ReadonlyMap<string, readonly P[]>,
): { category: C; posts: P[] }[] {
  const sections: { category: C; posts: P[] }[] = []
  for (const category of topLevel(categories)) {
    const posts = sortNewestFirst(postsByCategory.get(category.id) ?? []).slice(0, SECTION_POSTS_MAX)
    if (posts.length > 0) sections.push({ category, posts })
  }
  return sections
}
