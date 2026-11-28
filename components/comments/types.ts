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
  author: { displayName: string; avatarId: string | null }
}
