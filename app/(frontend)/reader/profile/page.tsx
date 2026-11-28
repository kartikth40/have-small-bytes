import type { Metadata } from 'next'

import { ProfileForm } from '@/components/reader/ProfileForm'
import { ProfileShell } from '@/components/reader/ProfileShell'
import { NOINDEX, requireReaderPage } from '@/components/reader/readerGate'

export const metadata: Metadata = { title: 'Profile', description: 'Profile updation page.', robots: NOINDEX }
export const dynamic = 'force-dynamic'

export default async function ProfilePage() {
  const { displayName, avatarId } = await requireReaderPage('/reader/profile')
  return (
    <ProfileShell active="profile" displayName={displayName} avatarId={avatarId}>
      <ProfileForm displayName={displayName} avatarId={avatarId} />
    </ProfileShell>
  )
}
