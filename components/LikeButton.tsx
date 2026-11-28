'use client'

import { useSession } from 'next-auth/react'
import { useEffect, useId, useRef, useState } from 'react'
import { toast } from 'react-toastify'

import { showAuthToast } from './authToast'
import { apiRequest } from './comments/api'
import { formatCompact } from './home/format'
import { loadLikeState, type LikeState } from './likes/likeStates'
import { track } from '@/lib/analytics'

/** Keeps every copy of the button for one article in step (the rail, the in-flow copy, cards). */
const SYNC_EVENT = 'hsb:like-sync'
type SyncDetail = { postId: string; state: LikeState; source: string }

export type LikeButtonProps = {
  postId: string
  initialCount: number
  showCount?: boolean
  /**
   * `button` (default): the article's bordered icon button (styles/interactions.scss).
   * `inline`: small icon + count for post cards; styled by `className` / `likedClassName`.
   */
  variant?: 'button' | 'inline'
  className?: string
  likedClassName?: string
}

/**
 * Heart button with count. Optimistic toggle with rollback; signed-out readers get the "please sign
 * in" toast. The liked state is loaded through the batched loader, so many cards cost one request.
 */
export function LikeButton({
  postId,
  initialCount,
  showCount = true,
  variant = 'button',
  className,
  likedClassName,
}: LikeButtonProps) {
  const { status } = useSession()
  const [state, setState] = useState<LikeState>({ liked: false, count: initialCount })
  const [flash, setFlash] = useState(false)
  const [pending, setPending] = useState(false)
  const touched = useRef(false)
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const instanceId = useId()

  // Load whether the signed-in reader already likes the article (and the fresh count).
  useEffect(() => {
    if (status !== 'authenticated') return
    let cancelled = false
    void loadLikeState(postId).then((loaded) => {
      if (!cancelled && loaded && !touched.current) setState(loaded)
    })
    return () => {
      cancelled = true
    }
  }, [status, postId])

  // Mirror changes made through another copy of the button.
  useEffect(() => {
    const onSync = (event: Event) => {
      const detail = (event as CustomEvent<SyncDetail>).detail
      if (detail.postId === postId && detail.source !== instanceId) {
        touched.current = true
        setState(detail.state)
      }
    }
    window.addEventListener(SYNC_EVENT, onSync)
    return () => window.removeEventListener(SYNC_EVENT, onSync)
  }, [postId, instanceId])

  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current)
    },
    [],
  )

  function publish(next: LikeState) {
    window.dispatchEvent(new CustomEvent<SyncDetail>(SYNC_EVENT, { detail: { postId, state: next, source: instanceId } }))
  }

  async function toggle() {
    if (pending || status === 'loading') return
    if (status !== 'authenticated') {
      setFlash(true)
      if (flashTimer.current) clearTimeout(flashTimer.current)
      flashTimer.current = setTimeout(() => setFlash(false), 1000)
      showAuthToast()
      return
    }
    touched.current = true
    const previous = state
    const optimistic = { liked: !previous.liked, count: Math.max(0, previous.count + (previous.liked ? -1 : 1)) }
    setPending(true)
    setState(optimistic)
    publish(optimistic)
    const result = await apiRequest<LikeState>('POST', '/api/likes', { postId })
    setPending(false)
    if (result.ok) {
      setState(result.data)
      publish(result.data)
      track({ name: 'like', params: { post_id: postId, liked: result.data.liked, location: inline ? 'card' : 'article' } })
    } else {
      setState(previous)
      publish(previous)
      if (result.status === 401) showAuthToast()
      else toast.error(result.message || 'Something went wrong! Please try again later.', { toastId: 'like_error' })
    }
  }

  const on = state.liked || flash
  const inline = variant === 'inline'
  const size = inline ? 13 : 18
  const classes = inline
    ? [className, on ? likedClassName : null].filter(Boolean).join(' ')
    : `fb-btn${on ? ' fb-btn--liked' : ''}`
  const label = `${state.liked ? 'Unlike' : 'Like'} this article (${state.count} ${state.count === 1 ? 'like' : 'likes'})`

  return (
    <button
      type="button"
      className={classes}
      data-feedback-btn={inline ? undefined : ''}
      aria-pressed={state.liked}
      aria-label={label}
      title={inline ? label : undefined}
      aria-disabled={pending}
      onClick={(event) => {
        // On a card the button sits inside the article link area; never follow it.
        event.preventDefault()
        event.stopPropagation()
        void toggle()
      }}
    >
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill={on ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth={inline ? 2 : 1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M12 20.5s-7.5-4.6-9.2-9.4C1.6 7.9 3.4 4.8 6.6 4.8c2 0 3.6 1.1 5.4 3 1.8-1.9 3.4-3 5.4-3 3.2 0 5 3.1 3.8 6.3C19.5 15.9 12 20.5 12 20.5z" />
      </svg>
      {showCount ? (
        <span className={inline ? undefined : 'fb-btn__count'} aria-hidden={inline ? true : undefined}>
          {inline ? formatCompact(state.count) : state.count}
        </span>
      ) : null}
    </button>
  )
}
