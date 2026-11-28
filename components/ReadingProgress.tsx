'use client'

import { useEffect, useRef } from 'react'
import { computeProgress } from '@/lib/readingProgress'
import styles from '@/styles/ui/chrome.module.scss'

/**
 * 2 px accent line directly under the sticky header for article pages. Measures the
 * `[data-article-body]` element. Decorative only.
 */
export function ReadingProgress() {
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let frame = 0

    const update = () => {
      frame = 0
      const bar = barRef.current
      const body = document.querySelector<HTMLElement>('[data-article-body]')
      if (!bar || !body) return
      const rect = body.getBoundingClientRect()
      const top = rect.top + window.scrollY
      const progress = computeProgress(top, rect.height, window.innerHeight, window.scrollY)
      bar.style.width = `${progress * 100}%`
    }

    const schedule = () => {
      if (frame === 0) frame = window.requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule, { passive: true })
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame !== 0) window.cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <div className={styles.progressTrack} aria-hidden="true">
      <div ref={barRef} className={styles.progressBar} />
    </div>
  )
}
