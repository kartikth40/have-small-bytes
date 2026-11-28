// No 'server-only' import: loaded by the Payload CLI (plain Node ESM).
// This module is only imported from Payload hooks and server components.
import { unlink } from 'node:fs/promises'
import path from 'node:path'

// `.js` extension required: loaded by the Payload CLI as plain Node ESM (see lib/cal/revalidate.ts).
import { revalidatePath } from 'next/cache.js'
import type { Payload, PayloadRequest } from 'payload'

import type { MediaId } from '../lib/mediaRefs'

export type ReferencingPost = { id: number | string; title: string; slug: string }

export type ReferencingPosts = {
  /** Number of distinct Articles that reference the media in a current row or the latest draft. */
  count: number
  /** Up to `limit` Articles, sorted by title. */
  posts: ReferencingPost[]
}

export const USED_IN_LIMIT = 50

/**
 * Articles that reference a media record, across current rows (`draft: false`) and the latest
 * draft of each Article (`draft: true`), merged by post id (design section 5, step 4).
 */
export async function findReferencingPosts(
  payload: Payload,
  mediaId: MediaId,
  req?: Partial<PayloadRequest>,
  limit: number = USED_IN_LIMIT,
): Promise<ReferencingPosts> {
  const byId = new Map<string, ReferencingPost>()

  for (const draft of [false, true]) {
    const result = await payload.find({
      collection: 'posts',
      where: { mediaRefs: { equals: mediaId } },
      draft,
      limit: 0,
      pagination: false,
      depth: 0,
      select: { title: true, slug: true },
      overrideAccess: true,
      ...(req ? { req } : {}),
    })
    for (const doc of result.docs as unknown as Array<{ id: number | string; title?: string; slug?: string }>) {
      const key = String(doc.id)
      // Prefer the latest draft's title when both exist.
      if (!byId.has(key) || draft) {
        byId.set(key, { id: doc.id, title: doc.title ?? '', slug: doc.slug ?? '' })
      }
    }
  }

  const posts = [...byId.values()].sort((a, b) => a.title.localeCompare(b.title))
  return { count: posts.length, posts: posts.slice(0, Math.max(0, limit)) }
}

/**
 * Safety net after a successful delete: unlinks exactly `<mediaDir>/<filename>`.
 * Never a pattern, because `<hash12>-1.webp` can belong to a different record (5.21).
 */
export async function unlinkExactFile(mediaDir: string, filename: unknown): Promise<void> {
  if (typeof filename !== 'string' || filename === '') return
  if (filename !== path.basename(filename) || filename.includes('..')) return
  try {
    await unlink(path.join(mediaDir, filename))
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code === 'ENOENT') return
    throw err
  }
}

/** Public path of an Article page. */
export const articlePath = (slug: string): string => `/post/${slug}`

/**
 * Revalidates the pages of the Articles that reference `mediaId` (used when the file was replaced).
 * Never throws: revalidation is best effort and unavailable outside a Next.js request.
 */
export async function revalidateReferencingArticles(
  payload: Payload,
  mediaId: MediaId,
  req?: Partial<PayloadRequest>,
): Promise<void> {
  try {
    const { posts } = await findReferencingPosts(payload, mediaId, req, Number.MAX_SAFE_INTEGER)
    for (const post of posts) {
      if (post.slug) revalidatePath(articlePath(post.slug))
    }
  } catch (err) {
    payload.logger.error({ err, msg: 'media-replaced: article revalidation failed' })
  }
}
