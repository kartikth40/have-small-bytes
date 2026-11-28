'use client'

import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { useEffect, useId, useRef, useState } from 'react'
import { toast } from 'react-toastify'

import { apiRequest, signInHref } from './comments/api'

type LikeState = { liked: boolean; count: number }

/** Keeps the rail and the in-flow copies of the button in step (the page renders several). */
const SYNC_EVENT = 'hsb:like-sync'
type SyncDetail = { postId: string; state: LikeState; source: string }

export type LikeButtonProps = {
  postId: string
  initialCount: number
  showCount?: boolean
}

/**
 * Compact heart icon button with count (styles in styles/interactions.scss). Optimistic toggle with rollback; signed-out
 * readers get the old "please sign in" toast with a link to the sign-in page.
 */
export function LikeButton({ postId, initialCount, showCount = true }: LikeButtonProps) {
  const { status } = useSession()
  const [state, setState] = useState<LikeState>({ liked: false, count: initialCount })
  const [flash, setFlash] = useState(false)
  const [pending, setPending] = useState(false)
  const touched = useRef(false)
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const instanceId = useId()

  // Load whether the signed-in reader already likes the article.
  useEffect(() => {
    if (status !== 'authenticated') return
    let cancelled = false
    void apiRequest<LikeState>('GET', `/api/likes?postId=${encodeURIComponent(postId)}`).then((result) => {
      if (!cancelled && result.ok && !touched.current) setState(result.data)
    })
    return () => {
      cancelled = true
    }
  }, [status, postId])

  // Mirror changes made through the other copy of the button.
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
    window.dispatchEvent(
      new CustomEvent<SyncDetail>(SYNC_EVENT, { detail: { postId, state: next, source: instanceId } }),
    )
  }

  function showAuthToast() {
    toast.warn(
      <span>
        Please{' '}
        <Link
          href={signInHref()}
          style={{ color: 'var(--accent)', fontWeight: 600, textDecoration: 'underline' }}
          onClick={() => toast.dismiss()}
        >
          sign in
        </Link>{' '}
        to continue.
      </span>,
      { toastId: 'auth-required', autoClose: 5000 },
    )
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
    } else {
      setState(previous)
      publish(previous)
      toast.error(result.message || 'Something went wrong! Please try again later.', { toastId: 'like_error' })
    }
  }

  const on = state.liked || flash

  return (
    <button
      type="button"
      className={`fb-btn${on ? ' fb-btn--liked' : ''}`}
      data-feedback-btn=""
      aria-pressed={state.liked}
      aria-label={state.liked ? 'Unlike this article' : 'Like this article'}
      aria-disabled={pending}
      onClick={() => void toggle()}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M12 20.5s-7.5-4.6-9.2-9.4C1.6 7.9 3.4 4.8 6.6 4.8c2 0 3.6 1.1 5.4 3 1.8-1.9 3.4-3 5.4-3 3.2 0 5 3.1 3.8 6.3C19.5 15.9 12 20.5 12 20.5z" />
      </svg>
      {showCount ? <span className="fb-btn__count">{state.count}</span> : null}
    </button>
  )
}
