/**
 * Post readers of the Content_Access_Layer.
 * Public readers always pass `overrideAccess: false` and `draft: false`.
 * Only the two preview readers are privileged; callers must check a token or
 * a Payload session first.
 *
 * Server-only module.
 */
import 'server-only'

import config from '@payload-config'
import { getPayload, type Where } from 'payload'

import { log } from '../log'
import { selectRelated, RELATED_LIMIT, type CandidateCard } from '../related'

import { cached } from './cache'
import { findCardRows, findCardRowsByIds, PAGE_SIZE, safePage, type CardRow } from './cards'
import { toPostView, type PostInput } from './dto'
import type { Page, PostCard, PostView } from './types'

const POST_DEPTH = 2
const POST_REVALIDATE_SECONDS = 3600
const LISTING_REVALIDATE_SECONDS = 3600
const RELATED_TAG_CANDIDATES = 40
const RELATED_CATEGORY_CANDIDATES = 20

export async function getPostBySlug(slug: string): Promise<PostView | null> {
  const read = cached(
    ['cal', 'post', slug],
    [`post:${slug}`, 'posts'],
    async (): Promise<PostView | null> => {
      const payload = await getPayload({ config })
      const result = await payload.find({
        collection: 'posts',
        where: { slug: { equals: slug } },
        limit: 1,
        pagination: false,
        depth: POST_DEPTH,
        draft: false,
        overrideAccess: false,
      })
      const doc = result.docs[0]
      return doc ? toPostView(doc as unknown as PostInput) : null
    },
    POST_REVALIDATE_SECONDS,
  )
  return read()
}

/** Latest draft (or published version) by id. Privileged and uncached. */
async function readLatestById(id: string): Promise<PostView | null> {
  const payload = await getPayload({ config })
  try {
    const doc = await payload.findByID({
      collection: 'posts',
      id,
      depth: POST_DEPTH,
      draft: true,
      overrideAccess: true,
    })
    return doc ? toPostView(doc as unknown as PostInput) : null
  } catch (error) {
    // Payload throws NotFound for an unknown id. Anything else (database down) is a real failure.
    if ((error as { name?: unknown } | null)?.name !== 'NotFound') log.error('posts', 'post lookup failed', error)
    return null
  }
}

/** Call only after the signed Draft_Preview_Link token has been verified. */
export function getPostForPreview(id: string): Promise<PostView | null> {
  return readLatestById(id)
}

/** Call only after the Payload session check of the live-preview page. */
export function getPostForLivePreview(id: string): Promise<PostView | null> {
  return readLatestById(id)
}

export type ListPostsOptions = {
  /** 1-based. Callers validate with `parsePageParam` and compare with `totalPages`. */
  page: number
  /** One category id. Does not include descendants. */
  categoryId?: string
  /** Category id plus descendants (from `getCategoryBySlug().descendantIds`). Takes precedence over `categoryId`. */
  categoryIds?: string[]
  tagId?: string
}

/** Published articles, newest first, 12 per page, optionally scoped to categories or a tag. */
export async function listPosts(opts: ListPostsOptions): Promise<Page<PostCard>> {
  const page = safePage(opts.page)
  const categoryIds = opts.categoryIds ?? (opts.categoryId ? [opts.categoryId] : undefined)
  const tagId = opts.tagId

  const clauses: Where[] = []
  if (categoryIds) clauses.push({ category: { in: categoryIds } })
  if (tagId) clauses.push({ tags: { equals: tagId } })
  const where: Where | undefined = clauses.length > 0 ? { and: clauses } : undefined

  const tags = ['posts']
  if (categoryIds) tags.push('categories')
  if (tagId) tags.push('tags')

  const read = cached(
    ['cal', 'posts', 'list', String(page), (categoryIds ?? []).join(','), tagId ?? ''],
    tags,
    async (): Promise<Page<PostCard>> => {
      const result = await findCardRows({ where, limit: PAGE_SIZE, page })
      return {
        items: result.rows.map((r) => r.card),
        page,
        totalPages: result.totalPages,
        totalDocs: result.totalDocs,
      }
    },
    LISTING_REVALIDATE_SECONDS,
  )
  return read()
}

const toCandidate = (row: CardRow): CandidateCard => ({
  id: row.card.id,
  publishedAt: row.card.publishedAt,
  tagIds: row.tagIds,
  categoryId: row.categoryId,
})

/** Up to 4 related articles: manual picks, else shared tags, then same category (two bounded queries). */
export async function getRelatedPosts(post: PostView): Promise<PostCard[]> {
  const read = cached(
    ['cal', 'related', post.id],
    [`post:${post.slug}`, 'posts'],
    async (): Promise<PostCard[]> => {
      const manualRows = await findCardRowsByIds(post.relatedPostIds.filter((id) => id !== post.id))
      const self = {
        id: post.id,
        tagIds: post.tags.map((t) => t.id),
        categoryId: post.category?.id ?? null,
      }
      if (manualRows.length > 0) {
        const ids = selectRelated(self, manualRows.map((r) => r.card), [], RELATED_LIMIT)
        const byId = new Map(manualRows.map((r) => [r.card.id, r.card]))
        return ids.map((id) => byId.get(id)).filter((c): c is PostCard => c !== undefined)
      }

      const [byTag, byCategory] = await Promise.all([
        self.tagIds.length > 0
          ? findCardRows({
              where: { and: [{ tags: { in: self.tagIds } }, { id: { not_equals: post.id } }] },
              limit: RELATED_TAG_CANDIDATES,
            })
          : null,
        self.categoryId !== null
          ? findCardRows({
              where: { and: [{ category: { equals: self.categoryId } }, { id: { not_equals: post.id } }] },
              limit: RELATED_CATEGORY_CANDIDATES,
            })
          : null,
      ])
      const rows = new Map<string, CardRow>()
      for (const row of [...(byTag?.rows ?? []), ...(byCategory?.rows ?? [])]) {
        if (!rows.has(row.card.id)) rows.set(row.card.id, row)
      }
      const ids = selectRelated(self, [], [...rows.values()].map(toCandidate), RELATED_LIMIT)
      return ids.map((id) => rows.get(id)?.card).filter((c): c is PostCard => c !== undefined)
    },
    POST_REVALIDATE_SECONDS,
  )
  return read()
}
