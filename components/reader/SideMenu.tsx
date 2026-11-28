'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useEffect, useState } from 'react'

import { SignOutButton } from '@/components/SignOutButton'
import styles from '@/styles/ui/pages/profile.module.scss'

import { avatarSrc, initialOf, sendJson } from './formUtils'
import { UNREAD_EVENT } from './NotificationsList'

export type ProfileSection = 'profile' | 'notifications' | 'password' | 'delete'

type Props = { active: ProfileSection; notifications: boolean; displayName: string; avatarId: string | null }

type UnreadState = { key: string; count: number }

/**
 * Settings sidebar: reader avatar and name, section links (the active one carries aria-current="page")
 * and Sign out. Below 768 px it is a horizontally scrollable tab row.
 */
export function SideMenu({ active, notifications, displayName, avatarId }: Props) {
  const pathname = usePathname()
  const { data: session } = useSession()
  const [unreadState, setUnreadState] = useState<UnreadState>({ key: '', count: 0 })
  const fetchKey = notifications ? pathname : ''

  useEffect(() => {
    if (!fetchKey) return
    let cancelled = false
    // setState only in async callbacks / event handlers, never synchronously in the effect body.
    void sendJson<{ unreadCount?: number }>('/api/notifications?page=1', 'GET').then((result) => {
      if (cancelled || !result.ok) return
      setUnreadState({ key: fetchKey, count: result.data?.unreadCount ?? 0 })
    })
    const onUnread = (event: Event) => {
      const count = Number((event as CustomEvent<number>).detail)
      setUnreadState({ key: fetchKey, count: Number.isFinite(count) ? count : 0 })
    }
    window.addEventListener(UNREAD_EVENT, onUnread)
    return () => {
      cancelled = true
      window.removeEventListener(UNREAD_EVENT, onUnread)
    }
  }, [fetchKey])

  const unread = notifications ? unreadState.count : 0
  const name = session?.user?.name || displayName
  const src = avatarSrc(session?.avatarId ?? avatarId)
  const current = (key: ProfileSection) => (active === key ? 'page' : undefined)

  return (
    <aside className={styles.sidebar}>
      <div className={styles.who}>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- local fixed avatar, no optimizer
          <img src={src} alt="" width={32} height={32} className={styles.avatarLg} />
        ) : (
          <span className={`${styles.avatarFallback} ${styles.avatarLg}`} aria-hidden="true">
            {initialOf(name)}
          </span>
        )}
        <span className={styles.whoName}>{name}</span>
      </div>
      <nav className={styles.nav} aria-label="Profile sections">
        <Link className={styles.navItem} aria-current={current('profile')} href="/reader/profile">
          Profile
        </Link>
        {notifications ? (
          <Link className={styles.navItem} aria-current={current('notifications')} href="/reader/profile/notifications">
            Notifications
            {unread > 0 ? (
              <>
                <span className={`badge badge--accent ${styles.navCount}`} aria-hidden="true">
                  {unread > 99 ? '99+' : unread}
                </span>
                <span className="visually-hidden"> ({unread} unread)</span>
              </>
            ) : null}
          </Link>
        ) : null}
        <Link className={styles.navItem} aria-current={current('password')} href="/reader/profile/reset-password">
          Password
        </Link>
        <Link
          className={`${styles.navItem} ${styles.navDanger}`}
          aria-current={current('delete')}
          href="/reader/profile/delete-account"
        >
          Delete account
        </Link>
        <div className={styles.signout}>
          <SignOutButton className={styles.navItem} />
        </div>
      </nav>
    </aside>
  )
}
