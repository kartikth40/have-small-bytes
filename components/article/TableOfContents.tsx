'use client'

import { useEffect, useState } from 'react'

import styles from '@/styles/ui/pages/article.module.scss'

import type { TocItem } from './toc'

/** A heading counts as "reached" once its top passes this line (header height plus a margin). */
const ACTIVE_OFFSET_PX = 96

/**
 * "On this page" list for the right rail. Plain anchors (work without JavaScript); on the client
 * it highlights the section currently being read: the last heading whose top has scrolled past
 * the line under the header, or the last heading once the page bottom is reached.
 */
export function TableOfContents({ items }: { items: TocItem[] }) {
  const [activeId, setActiveId] = useState<string | null>(null)

  useEffect(() => {
    const headings = items
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null)
    if (headings.length === 0) return

    let frame = 0
    const update = () => {
      frame = 0
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
      let current: string | null = null
      if (atBottom) {
        current = headings[headings.length - 1]!.id
      } else {
        for (const el of headings) {
          if (el.getBoundingClientRect().top - ACTIVE_OFFSET_PX <= 0) current = el.id
          else break
        }
      }
      setActiveId(current)
    }
    const schedule = () => {
      if (frame === 0) frame = window.requestAnimationFrame(update)
    }

    schedule()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame !== 0) window.cancelAnimationFrame(frame)
    }
  }, [items])

  if (items.length < 2) return null
  return (
    <nav className={styles.toc} aria-labelledby="article-toc-heading">
      <p id="article-toc-heading" className={styles.tocTitle}>
        On this page
      </p>
      <ol className={styles.tocList}>
        {items.map((item) => {
          const active = item.id === activeId
          const classes = [item.level === 3 ? styles.tocSub : '', active ? styles.tocActive : '']
            .filter(Boolean)
            .join(' ')
          return (
            <li key={item.id} className={classes || undefined}>
              <a href={`#${item.id}`} aria-current={active ? 'location' : undefined}>
                {item.text}
              </a>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
