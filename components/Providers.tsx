'use client'

import { SessionProvider } from 'next-auth/react'
import type { ReactNode } from 'react'

/** Wraps the site in the NextAuth session context (fetches /api/auth/session). Skipped when readers are disabled. */
export function Providers({ readers, children }: { readers: boolean; children: ReactNode }) {
  if (!readers) return <>{children}</>
  return <SessionProvider refetchOnWindowFocus={false}>{children}</SessionProvider>
}
