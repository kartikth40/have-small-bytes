import type { UIFieldServerComponent } from 'payload'

import { findReferencingPosts, USED_IN_LIMIT } from '../../server/media-guard'

/**
 * Admin field for the media edit view: lists up to 50 Articles that use this image
 * (current rows and latest drafts) plus the total count (5.20).
 * Registered on `collections/Media.ts` as a `ui` field.
 */
export const UsedIn: UIFieldServerComponent = async ({ id, payload, req }) => {
  if (id === undefined) return null
  if (req.user?.collection !== 'users') return null

  const { count, posts } = await findReferencingPosts(payload, id, req, USED_IN_LIMIT)

  return (
    <div className="field-type" style={{ marginBottom: 'var(--base)' }}>
      <strong>Used in</strong>
      <p>
        {count === 0 ? 'Not used in any Article.' : `${count} ${count === 1 ? 'Article' : 'Articles'}`}
      </p>
      {count > 0 && (
        <ul>
          {posts.map((post) => (
            <li key={String(post.id)}>
              <a href={`/admin/collections/posts/${post.id}`}>{post.title || `Untitled (${post.id})`}</a>
            </li>
          ))}
        </ul>
      )}
      {count > posts.length && <p>and {count - posts.length} more</p>}
    </div>
  )
}

export default UsedIn
