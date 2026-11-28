'use client'

import { useEffect, useId, useRef, useState } from 'react'

import { apiRequest } from './comments/api'
import { track as trackEvent } from '@/lib/analytics'

export type ShareButtonProps = {
  postId: string
  title: string
  /** Share count from the server render. */
  initialCount?: number
}

type Channel = 'copy' | 'twitter' | 'linkedin'

const COOLDOWN_MS = 24 * 60 * 60 * 1000
const SYNC_EVENT = 'hsb:share-sync'

function storageKey(postId: string) {
  return `hsb:shared:${postId}`
}

function canShare(postId: string, channel: Channel): boolean {
  try {
    const raw = window.localStorage.getItem(storageKey(postId))
    const stamps = (raw ? JSON.parse(raw) : {}) as Record<string, number>
    const last = stamps[channel]
    return !last || Date.now() - last > COOLDOWN_MS
  } catch {
    return true
  }
}

function markShared(postId: string, channel: Channel) {
  try {
    const raw = window.localStorage.getItem(storageKey(postId))
    const stamps = (raw ? JSON.parse(raw) : {}) as Record<string, number>
    stamps[channel] = Date.now()
    window.localStorage.setItem(storageKey(postId), JSON.stringify(stamps))
  } catch {
    // Storage blocked: the server-side rate limit still applies.
  }
}

/**
 * Compact share menu (styles in styles/interactions.scss): copy link, Twitter / X, LinkedIn. A share is recorded with
 * `POST /api/shares { postId }`, at most once per channel and day per browser.
 */
export function ShareButton({ postId, title, initialCount = 0 }: ShareButtonProps) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [count, setCount] = useState(initialCount)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const instanceId = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  // Mirror counts recorded through the other copy of the button.
  useEffect(() => {
    const onSync = (event: Event) => {
      const detail = (event as CustomEvent<{ postId: string; source: string }>).detail
      if (detail.postId === postId && detail.source !== instanceId) setCount((n) => n + 1)
    }
    window.addEventListener(SYNC_EVENT, onSync)
    return () => window.removeEventListener(SYNC_EVENT, onSync)
  }, [postId, instanceId])

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  function track(channel: Channel) {
    if (!canShare(postId, channel)) return
    void apiRequest('POST', '/api/shares', { postId }).then((result) => {
      if (!result.ok) return
      markShared(postId, channel)
      trackEvent({ name: 'share', params: { item_id: postId, method: channel, content_type: 'article' } })
      setCount((n) => n + 1)
      window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { postId, source: instanceId } }))
    })
  }

  async function copyLink() {
    const url = window.location.href
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      return
    }
    track('copy')
    setCopied(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      setCopied(false)
      setOpen(false)
    }, 1500)
  }

  function shareTwitter() {
    track('twitter')
    const url = window.location.href
    window.open(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`,
      '_blank',
      'noopener,noreferrer',
    )
    setOpen(false)
  }

  function shareLinkedIn() {
    track('linkedin')
    const url = window.location.href
    window.open(
      `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
      '_blank',
      'noopener,noreferrer',
    )
    setOpen(false)
  }

  return (
    <div className="share" ref={wrapperRef}>
      <button
        type="button"
        className="fb-btn"
        data-feedback-btn=""
        onClick={() => setOpen((v) => !v)}
        title="Share"
        aria-label={`Share this article (${count} shares)`}
        aria-haspopup="true"
        aria-expanded={open}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
          <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
        </svg>
        <span className="fb-btn__count">{count}</span>
      </button>

      {open ? (
        <div className="share__menu">
          <button type="button" onClick={() => void copyLink()} className="share__option">
            <span className="share__icon">
              {copied ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
              )}
            </span>
            {copied ? 'Copied!' : 'Copy link'}
          </button>

          <button type="button" onClick={shareTwitter} className="share__option">
            <span className="share__icon">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.737-8.835L1.254 2.25H8.08l4.253 5.622 5.911-5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
            </span>
            Twitter / X
          </button>

          <button type="button" onClick={shareLinkedIn} className="share__option">
            <span className="share__icon">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
              </svg>
            </span>
            LinkedIn
          </button>
        </div>
      ) : null}
    </div>
  )
}
