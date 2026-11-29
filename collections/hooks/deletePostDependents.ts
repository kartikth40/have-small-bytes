import type { CollectionBeforeDeleteHook } from 'payload'

/**
 * Removes the rows that belong to a post before the post itself is deleted.
 *
 * `comments`, `post_likes`, `post_stats` and `notifications` have a required `post_id`, but the
 * foreign keys Payload generates use `ON DELETE SET NULL`. Without this hook Postgres rejects the
 * delete (not-null violation), so any post with a view, like or comment could not be deleted.
 *
 * Runs inside the delete transaction (`req`): if anything fails, nothing is removed.
 * Order: notifications first (they also reference comments), then comments, likes and counters.
 */
const DEPENDENTS = ['notifications', 'comments', 'post-likes', 'post-stats'] as const

export const deletePostDependents: CollectionBeforeDeleteHook = async ({ id, req }) => {
  for (const collection of DEPENDENTS) {
    await req.payload.delete({
      collection,
      where: { post: { equals: id } },
      overrideAccess: true,
      req,
      context: { skipRevalidate: true },
    })
  }
}
