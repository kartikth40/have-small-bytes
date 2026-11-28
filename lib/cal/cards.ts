/**
 * Shared post-card reader used by listings, related articles, home, feed and search.
 * Always `overrideAccess: false` and `draft: false`, so only published articles are returned.
 * Cards are built through the dto.ts whitelist, never by spreading a document.
 *
 * Server-only module.
 */
import 'server-only'

import config from '@payload-config'
import { getPayload, type Where } from 'payload'

import { toPostCard, type PostInput } from './dto'
import type { PostCard } from './types'

/** Articles per listing page (Requirement 6.3). */
export const PAGE_SIZE = 12

/** Excludes demo articles regardless of SHOW_DEMO_POSTS (feed and sitemap). */
export const NOT_DEMO: Where = { or: [{ demo: { equals: false } }, { demo: { exists: false } }] }

const CARD_DEPTH = 1

const CARD_SELECT = {
  title: true,
  slug: true,
  excerpt: true,
  publishedAt: true,
  readingTime: true,
  category: true,
  coverImage: true,
  featured: true,
  demo: true,
  tags: true,
} as const

/** A card plus the fields that selection logic needs but the public card does not carry. */
export type CardRow = {
  card: PostCard
  featured: boolean
  tagIds: string[]
  categoryId: string | null
}

type RawRow = PostInput & { featured?: boolean | null }

const idOf = (v: unknown): string | null => {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'object') {
    const id = (v as { id?: unknown }).id
    return id === undefined || id === null ? null : String(id)
  }
  return String(v)
}

function toRow(doc: unknown): CardRow {
  const raw = doc as RawRow
  return {
    card: toPostCard(raw),
    featured: raw.featured === true,
    tagIds: (raw.tags ?? []).map(idOf).filter((id): id is string => id !== null),
    categoryId: idOf(raw.category),
  }
}

export type CardPage = { rows: CardRow[]; page: number; totalPages: number; totalDocs: number }

/** Newest first. `where` is combined with the published-only access rule by Payload. */
export async function findCardRows(args: { where?: Where; limit: number; page?: number }): Promise<CardPage> {
  const payload = await getPayload({ config })
  const page = args.page ?? 1
  const result = await payload.find({
    collection: 'posts',
    where: args.where,
    limit: args.limit,
    page,
    depth: CARD_DEPTH,
    sort: ['-publishedAt', '-id'],
    select: CARD_SELECT,
    draft: false,
    overrideAccess: false,
  })
  return {
    rows: result.docs.map(toRow),
    page: result.page ?? page,
    totalPages: Math.max(1, result.totalPages),
    totalDocs: result.totalDocs,
  }
}

/** Published articles by id, in the order of `ids`. Unknown or unpublished ids are dropped. */
export async function findCardRowsByIds(ids: readonly string[]): Promise<CardRow[]> {
  const unique = Array.from(new Set(ids))
  if (unique.length === 0) return []
  const found = await findCardRows({ where: { id: { in: unique } }, limit: unique.length })
  const byId = new Map(found.rows.map((r) => [r.card.id, r]))
  return unique.map((id) => byId.get(id)).filter((r): r is CardRow => r !== undefined)
}

/** Clamps a page number to a positive safe integer (callers validate with `parsePageParam`). */
export function safePage(page: number): number {
  return Number.isSafeInteger(page) && page >= 1 ? page : 1
}
