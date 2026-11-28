import type { Metadata } from 'next'

import { AuthShell } from '@/components/reader/AuthShell'
import { PasswordResetFlow } from '@/components/reader/PasswordResetFlow'
import { NOINDEX, redirectIfSignedIn } from '@/components/reader/readerGate'

export const metadata: Metadata = { title: 'Forgot Password', description: 'forgot password page.', robots: NOINDEX }
export const dynamic = 'force-dynamic'

export default async function ForgotPage() {
  await redirectIfSignedIn()
  return (
    <AuthShell title="Reset your password" subtitle="We will email you a one-time code.">
      <PasswordResetFlow variant="auth" doneHref="/auth/signin" doneLabel="Sign in with your new password" />
    </AuthShell>
  )
}
