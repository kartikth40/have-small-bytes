'use client'

import { signOut, useSession } from 'next-auth/react'
import { toast } from 'react-toastify'

/** Sign out button with the "logged out" toast. Renders nothing when signed out. */
export function SignOutButton({ className = 'btn btn--ghost btn--sm' }: { className?: string }) {
  const { status } = useSession()
  if (status !== 'authenticated') return null
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        void signOut({ callbackUrl: '/' })
        toast.success('logged out', { autoClose: 1000 })
      }}
    >
      Sign out
    </button>
  )
}
