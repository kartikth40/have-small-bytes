import type { ReactNode } from 'react'

import { getFeatures } from '@/lib/cal'
import styles from '@/styles/ui/pages/profile.module.scss'

import { SideMenu, type ProfileSection } from './SideMenu'

export type { ProfileSection }

const HEADINGS: Record<ProfileSection, { title: string; description: string }> = {
  profile: { title: 'Profile', description: 'Choose how you appear next to your comments.' },
  notifications: { title: 'Notifications', description: 'Likes, comments and replies on your activity.' },
  password: { title: 'Password', description: 'Reset your password with a one-time code sent to your email.' },
  delete: { title: 'Delete account', description: 'Permanently remove your account and its data.' },
}

/**
 * Server component: settings layout with the sidebar (a tab row on mobile) and the content panel.
 * It renders the page's single h1 and description; sections render their own h2.
 */
export async function ProfileShell({
  active,
  displayName,
  avatarId,
  children,
}: {
  active: ProfileSection
  displayName: string
  avatarId: string | null
  children: ReactNode
}) {
  const { title, description } = HEADINGS[active]
  const { notifications } = await getFeatures()
  return (
    <div className="page">
      <div className={styles.layout}>
        <SideMenu active={active} notifications={notifications} displayName={displayName} avatarId={avatarId} />
        <div className={styles.content}>
          <header className={styles.pageHeader}>
            <h1 className={`page-title ${styles.pageTitle}`}>{title}</h1>
            <p className={styles.pageDesc}>{description}</p>
          </header>
          {children}
        </div>
      </div>
    </div>
  )
}
