import { getFeatures, getPostStats, type PostCard } from '@/lib/cal'

import type { StatsById } from './format'

/**
 * Server-side stats for the cards on a page. A failed lookup leaves that card without counts.
 * Likes and comments are left out (null) while the feature is switched off.
 */
export async function loadStats(posts: Pick<PostCard, 'id'>[]): Promise<StatsById> {
  const ids = [...new Set(posts.map((p) => p.id))]
  const [features, entries] = await Promise.all([
    getFeatures().catch(() => null),
    Promise.all(
      ids.map(async (id) => {
        try {
          return [id, await getPostStats(id)] as const
        } catch {
          return null
        }
      }),
    ),
  ])
  const out: StatsById = {}
  for (const e of entries) {
    if (!e) continue
    const [id, s] = e
    out[id] = {
      views: s.views,
      likes: features?.likes ? s.likes : null,
      comments: features?.comments ? (s.comments ?? 0) : null,
    }
  }
  return out
}
