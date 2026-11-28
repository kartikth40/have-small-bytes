import { getServerSession } from 'next-auth'
import { notFound, redirect } from 'next/navigation'

import { authOptions } from '@/lib/auth/authOptions'
import { getFeatures } from '@/lib/cal'

/** Server-side guard for the reader pages (use from server components only). */
export async function ensureReadersEnabled(): Promise<void> {
  if (!(await getFeatures()).readers) notFound()
}

/** 404 when readers are off, redirect to sign-in when there is no session. Returns the reader id, display name and avatar id. */
export async function requireReaderPage(
  path: string,
): Promise<{ readerId: number; displayName: string; avatarId: string | null }> {
  await ensureReadersEnabled()
  const session = await getServerSession(authOptions)
  const readerId = (session as { readerId?: number } | null)?.readerId
  if (!session || typeof readerId !== 'number') {
    redirect(`/auth/signin?callbackUrl=${encodeURIComponent(path)}`)
  }
  return { readerId, displayName: session.user?.name ?? '', avatarId: session.avatarId ?? null }
}

/** Redirects a signed-in reader away from the sign-in, sign-up and forgot pages. */
export async function redirectIfSignedIn(): Promise<void> {
  await ensureReadersEnabled()
  const session = await getServerSession(authOptions)
  if ((session as { readerId?: number } | null)?.readerId !== undefined) redirect('/reader/profile')
}

export const NOINDEX = { index: false, follow: false } as const
