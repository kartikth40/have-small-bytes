/**
 * RSS feed source (Requirements 7.10, 7.11): newest published articles, 20 by default.
 *
 * Server-only module.
 */
import 'server-only'

import { cached } from './cache'
import { findCardRows } from './cards'
import type { PostCard } from './types'

export const FEED_LIMIT = 20
const FEED_REVALIDATE_SECONDS = 3600

export async function listFeedPosts(limit: number = FEED_LIMIT): Promise<PostCard[]> {
  const size = Number.isInteger(limit) ? Math.min(Math.max(limit, 1), FEED_LIMIT) : FEED_LIMIT
  const read = cached(
    ['cal', 'feed', String(size)],
    ['feed', 'posts'],
    async (): Promise<PostCard[]> => (await findCardRows({ limit: size })).rows.map((r) => r.card),
    FEED_REVALIDATE_SECONDS,
  )
  return read()
}
