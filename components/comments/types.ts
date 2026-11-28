import type { PublicProfile } from '@/lib/readerProfile'

/**
 * Client-side copy of `CommentView` from `lib/cal/types.ts`. Client components must not import
 * `@/lib/cal`, so the shape is repeated here; the server passes values of the original type.
 */
export type CommentData = {
  id: string
  postId: string
  parentId: string | null
  body: string
  createdAt: string
  editedAt: string | null
  /** Removed by its author while it had replies: shown as "deleted", with no body or author. */
  deleted: boolean
  author: { displayName: string; avatarId: string | null; isAuthor: boolean; profile: PublicProfile | null }
}
