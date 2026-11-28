import type { Metadata } from 'next'

import { DeleteAccountForm } from '@/components/reader/DeleteAccountForm'
import { ProfileShell } from '@/components/reader/ProfileShell'
import { NOINDEX, requireReaderPage } from '@/components/reader/readerGate'

export const metadata: Metadata = { title: 'Delete Account', robots: NOINDEX }
export const dynamic = 'force-dynamic'

export default async function DeleteAccountPage() {
  const { displayName, avatarId } = await requireReaderPage('/reader/profile/delete-account')
  return (
    <ProfileShell active="delete" displayName={displayName} avatarId={avatarId}>
      <DeleteAccountForm />
    </ProfileShell>
  )
}
