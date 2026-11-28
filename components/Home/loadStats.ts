import { getPostStats, type PostCard } from '@/lib/cal'

import type { StatsById } from './format'

/** Server-side stats for the cards on a page. A failed lookup leaves that card without counts. */
export async function loadStats(posts: Pick<PostCard, 'id'>[]): Promise<StatsById> {
  const ids = [...new Set(posts.map((p) => p.id))]
  const entries = await Promise.all(
    ids.map(async (id) => {
      try {
        return [id, await getPostStats(id)] as const
      } catch {
        return null
      }
    }),
  )
  const out: StatsById = {}
  for (const e of entries) if (e) out[e[0]] = e[1]
  return out
}
