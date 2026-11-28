'use client'

import Link from 'next/link'
import { toast } from 'react-toastify'

import { signInHref } from './comments/api'

/**
 * "Please sign in to continue." warning with a link to the sign-in page. One toast at a time
 * (fixed id). The link colour comes from the toast type (styles/ui/toast.scss).
 */
export function showAuthToast(): void {
  toast.warn(
    <span>
      Please{' '}
      <Link href={signInHref()} onClick={() => toast.dismiss('auth-required')}>
        sign in
      </Link>{' '}
      to continue.
    </span>,
    { toastId: 'auth-required', autoClose: 5000 },
  )
}
