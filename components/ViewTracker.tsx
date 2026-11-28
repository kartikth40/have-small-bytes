'use client'

import { useEffect } from 'react'

import { apiRequest } from './comments/api'

/** Same as VIEW_COOLDOWN_SECONDS on the server: skip the request when it would not count anyway. */
const COOLDOWN_MS = 30 * 60 * 1000
const STORE_KEY = 'hsb:views'
const MIN_READ_MS = 8_000
const MAX_READ_MS = 30_000
/** Share of the article's reading time that counts as "read it" (YouTube-style engaged view). */
const READ_SHARE = 0.15
const SCROLL_SHARE = 0.2
const TICK_MS = 1_000

/** Visible reading time needed: 15 % of the reading time, between 8 and 30 seconds. */
export function requiredReadMs(readingTimeMinutes: number): number {
  const share = Math.max(0, readingTimeMinutes) * 60_000 * READ_SHARE
  return Math.min(MAX_READ_MS, Math.max(MIN_READ_MS, share))
}

type Stamps = Record<string, number>

function readStamps(): Stamps {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORE_KEY) ?? '{}') as unknown
    return parsed && typeof parsed === 'object' ? (parsed as Stamps) : {}
  } catch {
    return {}
  }
}

function writeStamp(postId: string, now: number): void {
  try {
    const stamps = readStamps()
    stamps[postId] = now
    // Keep only the last day so the entry stays small.
    for (const [id, at] of Object.entries(stamps)) if (now - at > 86_400_000) delete stamps[id]
    window.localStorage.setItem(STORE_KEY, JSON.stringify(stamps))
  } catch {
    // Storage blocked: the server-side dedupe still applies.
  }
}

function scrollShare(): number {
  const doc = document.documentElement
  const scrollable = doc.scrollHeight - window.innerHeight
  if (scrollable <= 0) return 1 // Short page: everything is on screen.
  return Math.min(1, window.scrollY / scrollable)
}

/**
 * Counts a view only when the visitor actually reads: the tab must be visible for the required
 * reading time (time in a background tab does not count), and the visitor must have scrolled at
 * least 20 % of the page or interacted with it (short pages count as fully scrolled).
 * A re-read counts again after 30 minutes; the server also enforces this (and a daily cap) per
 * anonymous viewer, without login or cookies. Renders nothing.
 */
export function ViewTracker({ postId, readingTime = 1 }: { postId: string; readingTime?: number }) {
  useEffect(() => {
    const last = readStamps()[postId]
    if (last !== undefined && Date.now() - last < COOLDOWN_MS) return

    const needed = requiredReadMs(readingTime)
    let visibleMs = 0
    let lastTick = document.visibilityState === 'visible' ? Date.now() : null
    let engaged = scrollShare() >= SCROLL_SHARE
    let sent = false

    function onScroll() {
      if (!engaged && scrollShare() >= SCROLL_SHARE) engaged = true
    }
    function onInteract() {
      engaged = true
    }
    function onVisibility() {
      if (document.visibilityState === 'visible') lastTick = Date.now()
      else {
        if (lastTick !== null) visibleMs += Date.now() - lastTick
        lastTick = null
      }
    }

    function stop() {
      window.clearInterval(timer)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('keydown', onInteract)
      window.removeEventListener('pointerdown', onInteract)
      document.removeEventListener('visibilitychange', onVisibility)
    }

    const timer = window.setInterval(() => {
      if (sent) return
      if (lastTick !== null) {
        const now = Date.now()
        visibleMs += now - lastTick
        lastTick = now
      }
      if (visibleMs >= needed && engaged) {
        sent = true
        writeStamp(postId, Date.now())
        void apiRequest('POST', '/api/views', { postId })
        stop()
      }
    }, TICK_MS)

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('keydown', onInteract)
    window.addEventListener('pointerdown', onInteract)
    document.addEventListener('visibilitychange', onVisibility)
    return stop
  }, [postId, readingTime])

  return null
}
