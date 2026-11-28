'use client'

import { useEffect, useRef, useState } from 'react'

import styles from '@/styles/ui/pages/comments.module.scss'

import { Avatar } from './Avatar'
import { CommentForm } from './CommentForm'
import { ProfileHover } from './ProfileHover'
import { timeAgo } from './timeAgo'
import type { CommentData as CommentView } from './types'

const REPLIES_COLLAPSED = 3

export type Viewer = { avatarId: string | null; name: string }

export type CommentItemProps = {
  comment: CommentView
  replies: CommentView[]
  isOwn: (comment: CommentView) => boolean
  /** Returns true (after showing the sign-in toast) when the reader is signed out. */
  requireAuth: () => boolean
  viewer: Viewer
  maxLength: number
  /** Id of a comment or reply opened through a `#comment-<id>` link, if any. */
  revealId: string | null
  onReply: (parentId: string, body: string) => Promise<string | null>
  onEdit: (id: string, body: string) => Promise<string | null>
  onDelete: (id: string) => Promise<string | null>
}

type SingleProps = Pick<CommentItemProps, 'isOwn' | 'maxLength' | 'onEdit' | 'onDelete'> & {
  comment: CommentView
  isReply: boolean
  hasReplies: boolean
  /** False under a deleted top-level comment: the thread takes no new replies. */
  canReply: boolean
  onReplyClick: () => void
}

function Single({ comment, isOwn, maxLength, onEdit, onDelete, isReply, hasReplies, canReply, onReplyClick }: SingleProps) {
  const [editing, setEditing] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const own = isOwn(comment)

  useEffect(() => {
    if (!menuOpen) return
    function onDown(e: MouseEvent) {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMenuOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  async function remove() {
    setError(null)
    setConfirming(false)
    const failure = await onDelete(comment.id)
    if (failure) setError(failure)
  }

  const age = timeAgo(comment.createdAt)

  if (comment.deleted) {
    // Removed by its author while it had replies: placeholder only, no author, body or actions.
    return (
      <div id={`comment-${comment.id}`} className={`${styles.item} ${styles.itemDeleted}`}>
        <div className={styles.itemAvatar}>
          <span className={styles.deletedAvatar} aria-hidden="true" />
        </div>
        <div className={styles.itemMain}>
          <div className={styles.meta}>
            <span>[deleted]</span>
            {age ? <span>{age} ago</span> : null}
          </div>
          <p className={`${styles.body} ${styles.bodyDeleted}`}>This comment was deleted.</p>
        </div>
      </div>
    )
  }

  return (
    <div id={`comment-${comment.id}`} className={styles.item}>
      <div className={styles.itemAvatar}>
        {comment.author.profile ? (
          // Same card as the name; skipped by Tab and screen readers (the name is the accessible trigger).
          <ProfileHover author={comment.author} redundant>
            <Avatar avatarId={comment.author.avatarId} name={comment.author.displayName} size={24} />
          </ProfileHover>
        ) : (
          <Avatar avatarId={comment.author.avatarId} name={comment.author.displayName} size={24} />
        )}
      </div>
      <div className={styles.itemMain}>
        <div className={styles.meta}>
          {comment.author.profile ? (
            <ProfileHover author={comment.author} label={`${comment.author.displayName}, show profile`}>
              <span className={styles.name}>{comment.author.displayName}</span>
            </ProfileHover>
          ) : (
            <span className={styles.name}>{comment.author.displayName}</span>
          )}
          {comment.author.isAuthor ? (
            <span className={styles.authorBadge} title="Author of this blog">
              Author
            </span>
          ) : null}
          {age ? <span>{age} ago</span> : null}
          {comment.editedAt ? <span>edited</span> : null}
        </div>

        {editing ? (
          <div style={{ marginTop: 'var(--space-2)' }}>
            <CommentForm
              variant="edit"
              label="Edit your comment"
              submitLabel="Save"
              maxLength={maxLength}
              initialBody={comment.body}
              autoFocus
              onCancel={() => setEditing(false)}
              onSubmit={async (body) => {
                const failure = await onEdit(comment.id, body)
                if (!failure) setEditing(false)
                return failure
              }}
            />
          </div>
        ) : (
          // Plain text only: React escapes it, and CSS keeps the line breaks.
          <p className={styles.body}>{comment.body}</p>
        )}

        {error ? (
          <p className={`error ${styles.errorLine}`} role="alert">
            {error}
          </p>
        ) : null}

        {confirming ? (
          <div className={styles.confirm} role="group" aria-label="Confirm delete">
            <span>
              {isReply || !hasReplies ? 'Delete this comment?' : 'Delete this comment? Its replies will stay.'}
            </span>
            <button type="button" className="btn btn--danger btn--sm" onClick={() => void remove()}>
              Delete
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </div>
        ) : !editing ? (
          <div className={styles.actions} data-open={menuOpen ? 'true' : undefined}>
            {canReply ? (
              <button type="button" className="btn btn--ghost btn--sm" onClick={onReplyClick}>
                Reply
              </button>
            ) : null}
            {own ? (
              <div className={styles.menuWrap} ref={menuRef}>
                <button
                  ref={triggerRef}
                  type="button"
                  className="btn btn--ghost btn--sm"
                  aria-label="Comment options"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  onClick={() => setMenuOpen((open) => !open)}
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <circle cx="3" cy="8" r="1.25" />
                    <circle cx="8" cy="8" r="1.25" />
                    <circle cx="13" cy="8" r="1.25" />
                  </svg>
                </button>
                {menuOpen ? (
                  <div className={styles.menu} role="menu">
                    <button
                      type="button"
                      role="menuitem"
                      className={styles.menuItem}
                      onClick={() => {
                        setMenuOpen(false)
                        setEditing(true)
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className={`${styles.menuItem} ${styles.menuItemDanger}`}
                      onClick={() => {
                        setMenuOpen(false)
                        setConfirming(true)
                      }}
                    >
                      Delete
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function CommentItem({
  comment,
  replies,
  isOwn,
  requireAuth,
  viewer,
  maxLength,
  revealId,
  onReply,
  onEdit,
  onDelete,
}: CommentItemProps) {
  const [expanded, setExpanded] = useState(false)
  const [replying, setReplying] = useState(false)

  const revealedReply = revealId !== null && replies.some((r) => r.id === revealId)
  const showAll = expanded || revealedReply || replies.length <= REPLIES_COLLAPSED
  const shown = showAll ? replies : replies.slice(0, REPLIES_COLLAPSED)
  const hiddenCount = replies.length - shown.length

  function openReplyForm() {
    if (requireAuth()) return
    setReplying(true)
  }

  const canReply = !comment.deleted
  const shared = { isOwn, maxLength, onEdit, onDelete, canReply }

  return (
    <li className={styles.thread}>
      <Single {...shared} comment={comment} isReply={false} hasReplies={replies.length > 0} onReplyClick={openReplyForm} />

      {shown.length > 0 ? (
        <ul className={styles.replies}>
          {shown.map((reply) => (
            <li key={reply.id}>
              <Single {...shared} comment={reply} isReply hasReplies={false} onReplyClick={openReplyForm} />
            </li>
          ))}
        </ul>
      ) : null}

      {replies.length > REPLIES_COLLAPSED && !revealedReply ? (
        <div className={styles.moreReplies}>
          <button type="button" className="btn btn--ghost btn--sm" aria-expanded={showAll} onClick={() => setExpanded(!showAll)}>
            {showAll ? 'Show fewer replies' : `Show ${hiddenCount} more ${hiddenCount === 1 ? 'reply' : 'replies'}`}
          </button>
        </div>
      ) : null}

      {replying && canReply ? (
        <div className={styles.replyComposer}>
          <CommentForm
            variant="reply"
            label={`Reply to ${comment.author.displayName}`}
            submitLabel="Reply"
            maxLength={maxLength}
            autoFocus
            avatar={<Avatar avatarId={viewer.avatarId} name={viewer.name} size={24} />}
            onBlocked={requireAuth}
            onCancel={() => setReplying(false)}
            onSubmit={async (body) => {
              const failure = await onReply(comment.id, body)
              if (!failure) {
                setReplying(false)
                // Make sure the new reply is visible.
                setExpanded(true)
              }
              return failure
            }}
          />
        </div>
      ) : null}
    </li>
  )
}
