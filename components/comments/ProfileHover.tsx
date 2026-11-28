'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

import { SOCIAL_PLATFORMS, websiteLabel } from '@/lib/readerProfile'
import styles from '@/styles/ui/pages/comments.module.scss'

import { Avatar } from './Avatar'
import type { CommentData } from './types'

const OPEN_DELAY_MS = 300
const CLOSE_DELAY_MS = 150

type Author = CommentData['author']

const ICON = {
  width: 14,
  height: 14,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: false,
}

const PinIcon = () => (
  <svg {...ICON}>
    <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
    <circle cx="12" cy="10" r="2.3" />
  </svg>
)
const LinkIcon = () => (
  <svg {...ICON}>
    <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" />
    <path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" />
  </svg>
)
const MailIcon = () => (
  <svg {...ICON}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M3.5 6.5 12 13l8.5-6.5" />
  </svg>
)

/** External links from Reader input: no referrer, no ranking credit, new tab. */
const EXTERNAL = { target: '_blank', rel: 'nofollow ugc noopener noreferrer' } as const

function Card({ author, id, onEnter, onLeave }: { author: Author; id: string; onEnter: () => void; onLeave: () => void }) {
  const p = author.profile
  const links = p ? SOCIAL_PLATFORMS.filter((platform) => p.social[platform.key]) : []
  const empty = !p || (!p.bio && !p.location && !p.website && !p.email && links.length === 0)
  return (
    <div
      id={id}
      role="dialog"
      aria-label={`${author.displayName}'s profile`}
      className={styles.profileCard}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
    >
      <div className={styles.profileHead}>
        <Avatar avatarId={author.avatarId} name={author.displayName} size={40} />
        <div className={styles.profileWho}>
          <span className={styles.profileName}>
            {author.displayName}
            {author.isAuthor ? <span className={styles.authorBadge}>Author</span> : null}
          </span>
          {p?.pronouns ? <span className={styles.profilePronouns}>{p.pronouns}</span> : null}
        </div>
      </div>

      {p?.bio ? <p className={styles.profileBio}>{p.bio}</p> : null}
      {empty ? <p className={styles.profileEmpty}>No profile details yet.</p> : null}

      {p && (p.location || p.website || p.email) ? (
        <ul className={styles.profileFacts}>
          {p.location ? (
            <li>
              <PinIcon />
              <span>{p.location}</span>
            </li>
          ) : null}
          {p.website ? (
            <li>
              <LinkIcon />
              <a href={p.website} {...EXTERNAL}>
                {websiteLabel(p.website)}
              </a>
            </li>
          ) : null}
          {p.email ? (
            <li>
              <MailIcon />
              <a href={`mailto:${p.email}`}>{p.email}</a>
            </li>
          ) : null}
        </ul>
      ) : null}

      {links.length > 0 ? (
        <ul className={styles.profileLinks} aria-label="Social links">
          {links.map((platform) => {
            const handle = p?.social[platform.key] ?? ''
            return (
              <li key={platform.key}>
                <a href={platform.url(handle)} {...EXTERNAL} title={`${platform.label}: ${handle}`}>
                  <span className={styles.profileLinkLabel}>{platform.label}</span>
                  <span className={styles.profileLinkHandle}>{handle}</span>
                </a>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}

/**
 * Wraps a commenter's avatar or name. Mouse: the profile card opens after a short hover and stays
 * open while the pointer is over the trigger or the card. Touch and keyboard: tap / Enter toggles
 * it. Escape or a click outside closes it.
 */
export function ProfileHover({
  author,
  children,
  label,
  redundant = false,
}: {
  author: Author
  children: ReactNode
  label?: string
  /** A second trigger for the same person (the avatar): kept out of the Tab order and accessibility tree. */
  redundant?: boolean
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLSpanElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** Opened by hover: the click that usually follows keeps it open instead of toggling it shut. */
  const byHover = useRef(false)
  const cardId = useId()

  const clear = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }
  const openSoon = () => {
    clear()
    timer.current = setTimeout(() => {
      byHover.current = true
      setOpen(true)
    }, OPEN_DELAY_MS)
  }
  const closeSoon = () => {
    clear()
    timer.current = setTimeout(() => setOpen(false), CLOSE_DELAY_MS)
  }

  useEffect(() => clear, [])

  useEffect(() => {
    if (!open) return
    function onDown(event: PointerEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <span ref={wrapRef} className={styles.profileWrap}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.profileTrigger}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? cardId : undefined}
        aria-label={label}
        tabIndex={redundant ? -1 : undefined}
        aria-hidden={redundant ? true : undefined}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') openSoon()
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') closeSoon()
        }}
        onClick={() => {
          clear()
          if (byHover.current && open) {
            byHover.current = false
            return
          }
          byHover.current = false
          setOpen((value) => !value)
        }}
      >
        {children}
      </button>
      {open ? <Card author={author} id={cardId} onEnter={clear} onLeave={closeSoon} /> : null}
    </span>
  )
}
