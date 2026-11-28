import type { Metadata } from 'next'

import { AuthShell } from '@/components/reader/AuthShell'
import { SignUpForm } from '@/components/reader/SignUpForm'
import { safeCallback } from '@/components/reader/formUtils'
import { NOINDEX, redirectIfSignedIn } from '@/components/reader/readerGate'

export const metadata: Metadata = { title: 'Signup', description: 'signup page.', robots: NOINDEX }
export const dynamic = 'force-dynamic'

type Props = { searchParams: Promise<{ callbackUrl?: string | string[] }> }

export default async function SignUpPage({ searchParams }: Props) {
  await redirectIfSignedIn()
  const params = await searchParams
  return (
    <AuthShell title="Create your account" subtitle="Like, comment and get notified about replies.">
      <SignUpForm callbackUrl={safeCallback(params.callbackUrl)} />
    </AuthShell>
  )
}
