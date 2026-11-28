import type { Metadata } from 'next'

import { AuthShell } from '@/components/reader/AuthShell'
import { SignInForm } from '@/components/reader/SignInForm'
import { safeCallback } from '@/components/reader/formUtils'
import { NOINDEX, redirectIfSignedIn } from '@/components/reader/readerGate'

export const metadata: Metadata = { title: 'Login', description: 'login page.', robots: NOINDEX }
export const dynamic = 'force-dynamic'

type Props = { searchParams: Promise<{ callbackUrl?: string | string[]; created?: string | string[] }> }

export default async function SignInPage({ searchParams }: Props) {
  await redirectIfSignedIn()
  const params = await searchParams
  return (
    <AuthShell title="Sign in" subtitle="Welcome back. Enter your details to continue.">
      <SignInForm callbackUrl={safeCallback(params.callbackUrl)} created={Boolean(params.created)} />
    </AuthShell>
  )
}
