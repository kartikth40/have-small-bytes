import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { NotificationsList } from '@/components/reader/NotificationsList'
import { ProfileShell } from '@/components/reader/ProfileShell'
import { NOINDEX, requireReaderPage } from '@/components/reader/readerGate'
import { getFeatures } from '@/lib/cal'

export const metadata: Metadata = { title: 'Notifications', robots: NOINDEX }
export const dynamic = 'force-dynamic'

export default async function NotificationsPage() {
  if (!(await getFeatures()).notifications) notFound()
  const { displayName, avatarId } = await requireReaderPage('/reader/profile/notifications')
  return (
    <ProfileShell active="notifications" displayName={displayName} avatarId={avatarId}>
      <NotificationsList />
    </ProfileShell>
  )
}
