import type { Metadata } from 'next'

import { PasswordResetFlow } from '@/components/reader/PasswordResetFlow'
import { ProfileShell } from '@/components/reader/ProfileShell'
import { NOINDEX, requireReaderPage } from '@/components/reader/readerGate'

export const metadata: Metadata = { title: 'Reset Password', robots: NOINDEX }
export const dynamic = 'force-dynamic'

export default async function ResetPasswordPage() {
  const { displayName, avatarId } = await requireReaderPage('/reader/profile/reset-password')
  return (
    <ProfileShell active="password" displayName={displayName} avatarId={avatarId}>
      <PasswordResetFlow variant="profile" doneHref="/reader/profile" doneLabel="Back to your profile" />
    </ProfileShell>
  )
}
