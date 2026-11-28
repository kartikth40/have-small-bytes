'use client'

import { useSession } from 'next-auth/react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'react-toastify'

import styles from '@/styles/ui/pages/comments.module.scss'

import { showAuthToast } from './authToast'
import { apiRequest, signInHref } from './comments/api'
import { Avatar } from './comments/Avatar'
import { CommentForm } from './comments/CommentForm'
import { CommentItem, type Viewer } from './comments/CommentItem'
import type { CommentData } from './comments/types'
import { track } from '@/lib/analytics'

export type CommentSectionProps = {
  postId: string
  initialComments: CommentData[]
  maxLength: number
}

/**
 * Comments with one level of replies. Bodies are plain text. Edit and delete are offered on the
 * reader's own comments; the server enforces ownership.
 */
export function CommentSection({ postId, initialComments, maxLength }: CommentSectionProps) {
  const { data: session, status } = useSession()
  const router = useRouter()
  const [comments, setComments] = useState<CommentData[]>(initialComments)
  const [revealId, setRevealId] = useState<string | null>(null)
  // Ids created in this tab. The public view carries no reader id, so ownership comes from here
  // and from the private /api/comments/mine response.
  const ownIds = useRef<Set<string>>(new Set())
  const [serverOwnIds, setServerOwnIds] = useState<ReadonlySet<string>>(() => new Set())
  const signedIn = status === 'authenticated'

  const viewer: Viewer = {
    avatarId: (session as { avatarId?: string | null } | null)?.avatarId ?? null,
    name: session?.user?.name ?? '',
  }

  useEffect(() => {
    // Signed out: isOwn() already returns false, so stale ids are never shown.
    if (!signedIn) return
    let cancelled = false
    void apiRequest<{ ids: number[] }>('GET', `/api/comments/mine?postId=${encodeURIComponent(postId)}`).then((result) => {
      if (cancelled || !result.ok || !Array.isArray(result.data?.ids)) return
      setServerOwnIds(new Set(result.data.ids.map(String)))
    })
    return () => {
      cancelled = true
    }
  }, [signedIn, postId])

  // Notification deep links (`#comment-<id>`): open the thread and scroll to the comment.
  useEffect(() => {
    function check() {
      // `#comments` (comment count on a post card): bring the section into view.
      if (window.location.hash === '#comments') {
        setTimeout(() => document.getElementById('comments')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150)
        return
      }
      const match = /^#comment-(.+)$/.exec(window.location.hash)
      if (!match) return
      const id = decodeURIComponent(match[1])
      setRevealId(id)
      setTimeout(() => document.getElementById(`comment-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150)
    }
    const first = setTimeout(check, 0)
    window.addEventListener('hashchange', check)
    return () => {
      clearTimeout(first)
      window.removeEventListener('hashchange', check)
    }
  }, [])

  const { roots, repliesByParent } = useMemo(() => {
    const byParent = new Map<string, CommentData[]>()
    const top: CommentData[] = []
    for (const c of comments) {
      if (c.parentId === null) top.push(c)
      else byParent.set(c.parentId, [...(byParent.get(c.parentId) ?? []), c])
    }
    // A deleted comment with no replies left has nothing to show.
    const visibleRoots = top.filter((c) => !c.deleted || (byParent.get(c.id)?.length ?? 0) > 0)
    return { roots: visibleRoots, repliesByParent: byParent }
  }, [comments])

  // Deleted placeholders are not counted.
  const liveCount = comments.filter((c) => !c.deleted).length

  function isOwn(comment: CommentData): boolean {
    if (!signedIn) return false
    return ownIds.current.has(comment.id) || serverOwnIds.has(comment.id)
  }

  /** True when the action must stop: the session is loading or the reader is signed out. */
  function requireAuth(): boolean {
    if (signedIn) return false
    if (status !== 'loading') showAuthToast()
    return true
  }

  function fail(result: { status: number; message: string }, toastId: string): string {
    if (result.status === 401) showAuthToast()
    else toast.error(result.message, { toastId })
    return result.message
  }

  async function create(body: string, parentId?: string): Promise<string | null> {
    const result = await apiRequest<CommentData>('POST', '/api/comments', {
      postId,
      ...(parentId ? { parentId } : {}),
      body,
    })
    if (!result.ok) return fail(result, 'error_add_cmt')
    ownIds.current.add(result.data.id)
    track({ name: 'comment', params: { post_id: postId, reply: Boolean(parentId) } })
    setComments((current) => [...current, result.data])
    toast.success(parentId ? 'Reply posted' : 'Comment posted', { toastId: 'cmt_posted' })
    router.refresh()
    return null
  }

  async function edit(id: string, body: string): Promise<string | null> {
    // Unchanged text: close the form without a request (the server would skip it too).
    const current = comments.find((c) => c.id === id)
    if (current && current.body === body.trim()) return null
    const result = await apiRequest<CommentData>('PATCH', '/api/comments', { id, body })
    if (!result.ok) return fail(result, 'error_edit')
    setComments((current) => current.map((c) => (c.id === id ? result.data : c)))
    toast.success('Comment updated', { toastId: 'cmt_updated' })
    router.refresh()
    return null
  }

  async function remove(id: string): Promise<string | null> {
    const result = await apiRequest<{ deleted: 'soft' | 'hard'; parentRemoved?: string }>('DELETE', '/api/comments', { id })
    if (!result.ok) return fail(result, 'error_dlt')
    const { deleted, parentRemoved } = result.data
    setComments((current) =>
      deleted === 'soft'
        ? // Kept as "deleted" so its replies stay in place.
          current.map((c) =>
            c.id === id
              ? { ...c, body: '', editedAt: null, deleted: true, author: { displayName: 'Deleted', avatarId: null, isAuthor: false, profile: null } }
              : c,
          )
        : current.filter((c) => c.id !== id && c.id !== parentRemoved),
    )
    toast.success('Comment deleted', { toastId: 'cmt_deleted' })
    router.refresh()
    return null
  }

  return (
    <section id={`comment-section-${postId}`} className={styles.section} aria-labelledby="comments-heading">
      <div className={styles.header}>
        <h2 id="comments-heading">Comments</h2>
        <span className={styles.count} aria-label={`${liveCount} comments`}>
          {liveCount}
        </span>
      </div>

      {status === 'unauthenticated' ? (
        <div className={`card card--static ${styles.signin}`}>
          <span>Sign in to join the discussion</span>
          <Link href={signInHref()} className="btn btn--primary btn--sm">
            Sign in
          </Link>
        </div>
      ) : (
        <CommentForm
          variant="comment"
          label="Add a comment"
          submitLabel={status === 'loading' ? 'Wait' : 'Comment'}
          maxLength={maxLength}
          avatar={<Avatar avatarId={viewer.avatarId} name={viewer.name} size={28} />}
          onBlocked={requireAuth}
          onSubmit={(b) => create(b)}
        />
      )}

      {roots.length === 0 ? (
        <div className={`empty ${styles.empty}`} style={{ marginTop: 'var(--space-6)' }}>
          No comments yet. Start the conversation.
        </div>
      ) : (
        <ul className={styles.list}>
          {roots.map((root) => (
            <CommentItem
              key={root.id}
              comment={root}
              replies={repliesByParent.get(root.id) ?? []}
              isOwn={isOwn}
              requireAuth={requireAuth}
              viewer={viewer}
              maxLength={maxLength}
              revealId={revealId}
              onReply={(parentId, body) => create(body, parentId)}
              onEdit={edit}
              onDelete={remove}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
