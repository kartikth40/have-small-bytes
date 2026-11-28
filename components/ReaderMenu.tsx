'use client'

import { useSession } from 'next-auth/react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import styles from '@/styles/ui/header.module.scss'
import { avatarSrc, initialOf, sendJson } from './reader/formUtils'

type UnreadState = { key: string; unread: boolean }

/**
 * Header session state: a "Login" button (placeholder while the session loads), or a profile link
 * (24 px avatar + display name from tablet width) to /reader/profile with a dot when there are
 * unread notifications. Hidden on the sign-in and sign-up pages. Sign out lives in components/SignOutButton.tsx.
 */
export function ReaderMenu({ notifications }: { notifications: boolean }) {
  const { status, data } = useSession()
  const pathname = usePathname()
  const signedIn = status === 'authenticated'
  const readerId = (data as { readerId?: number } | null)?.readerId
  // Refetch on navigation so the dot clears after the notifications page marks items read.
  const fetchKey = signedIn && notifications ? `${readerId ?? ''}|${pathname}` : ''
  const [unreadState, setUnreadState] = useState<UnreadState>({ key: '', unread: false })

  useEffect(() => {
    if (!fetchKey) return
    let cancelled = false
    // setState only in the async callback, never synchronously in the effect body.
    void sendJson<{ unreadCount?: number }>('/api/notifications?page=1', 'GET').then((result) => {
      if (cancelled || !result.ok) return
      setUnreadState({ key: fetchKey, unread: (result.data?.unreadCount ?? 0) > 0 })
    })
    return () => {
      cancelled = true
    }
  }, [fetchKey])

  if (pathname === '/auth/signin' || pathname === '/auth/signup') return null

  if (status === 'loading') {
    return <span className={styles.loginPlaceholder} aria-hidden="true" />
  }

  if (!signedIn) {
    return (
      <Link href="/auth/signin" className="btn btn--secondary btn--sm">
        Login
      </Link>
    )
  }

  // Keep the last known value while a refetch for a new path is in flight (no flicker).
  const unread = fetchKey !== '' && unreadState.key !== '' && unreadState.unread
  const name = data?.user?.name?.trim() ?? ''
  const avatarId = (data as { avatarId?: string | null } | null)?.avatarId
  const src = avatarSrc(avatarId)

  return (
    <Link href="/reader/profile" className={styles.readerLink}>
      <span className={styles.readerAvatar}>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- local fixed avatar, no optimizer
          <img src={src} alt="" width={24} height={24} className="avatar" />
        ) : (
          <span aria-hidden="true" className={styles.readerInitial}>
            {initialOf(name)}
          </span>
        )}
        {unread ? <span className={styles.notifyDot} aria-hidden="true" /> : null}
      </span>
      <span className={styles.readerName}>{name || 'Profile'}</span>
      {unread ? <span className="visually-hidden"> (unread notifications)</span> : null}
    </Link>
  )
}
