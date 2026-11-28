import type { Metadata } from 'next'

import { ProfileDetailsForm } from '@/components/reader/ProfileDetailsForm'
import { ProfileForm } from '@/components/reader/ProfileForm'
import { ProfileShell } from '@/components/reader/ProfileShell'
import { NOINDEX, requireReaderPage } from '@/components/reader/readerGate'
import { getOwnProfile } from '@/server/reader/profile'

export const metadata: Metadata = { title: 'Profile', description: 'Profile updation page.', robots: NOINDEX }

export const dynamic = 'force-dynamic'

export default async function ProfilePage() {
  const { readerId, displayName, avatarId } = await requireReaderPage('/reader/profile')
  const profile = await getOwnProfile(readerId)

  return (
    <ProfileShell active="profile" displayName={displayName} avatarId={avatarId}>
      <ProfileForm displayName={displayName} avatarId={avatarId} />
      <ProfileDetailsForm
        email={profile.email}
        initial={{
          bio: profile.bio ?? '',
          location: profile.location ?? '',
          pronouns: profile.pronouns ?? '',
          website: profile.website ?? '',
          github: profile.social.github ?? '',
          x: profile.social.x ?? '',
          linkedin: profile.social.linkedin ?? '',
          bluesky: profile.social.bluesky ?? '',
          showEmail: profile.showEmail,
        }}
      />
    </ProfileShell>
  )
}
