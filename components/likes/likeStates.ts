/**
 * Batched like-state reads. Every LikeButton on the page asks for its article here; the requests
 * made in the same tick are merged into one `GET /api/likes?ids=…` (chunks of BATCH_MAX ids), so a
 * page of post cards costs one request instead of one per card. Browser-side only.
 */
import { apiRequest } from '../comments/api'

export type LikeState = { liked: boolean; count: number }

/** Must not exceed LIKES_BATCH_MAX in server/schemas.ts. */
const BATCH_MAX = 60
const FLUSH_DELAY_MS = 10

type Waiter = (state: LikeState | null) => void

let queue = new Map<string, Waiter[]>()
let timer: ReturnType<typeof setTimeout> | null = null

async function flush(): Promise<void> {
  timer = null
  const batch = queue
  queue = new Map()
  const ids = [...batch.keys()]
  for (let i = 0; i < ids.length; i += BATCH_MAX) {
    const chunk = ids.slice(i, i + BATCH_MAX)
    const result = await apiRequest<{ items: Record<string, LikeState> }>(
      'GET',
      `/api/likes?ids=${chunk.map(encodeURIComponent).join(',')}`,
    )
    for (const id of chunk) {
      const state = result.ok ? (result.data.items?.[id] ?? null) : null
      for (const resolve of batch.get(id) ?? []) resolve(state)
    }
  }
}

/** Current like state for one article, or null when it could not be loaded. */
export function loadLikeState(postId: string): Promise<LikeState | null> {
  return new Promise((resolve) => {
    queue.set(postId, [...(queue.get(postId) ?? []), resolve])
    timer ??= setTimeout(() => void flush(), FLUSH_DELAY_MS)
  })
}
