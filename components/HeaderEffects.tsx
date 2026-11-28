'use client'

import { useEffect } from 'react'
import { toast, type Id } from 'react-toastify'

/**
 * Connection toasts: "No Internet Connection!" (sticky) while offline, "Back Online..." on return.
 * Renders nothing.
 */
export function HeaderEffects() {
  useEffect(() => {
    let toastId: Id = ''
    const onOffline = () => {
      toast.dismiss(toastId)
      toastId = toast.warning('No Internet Connection!', { autoClose: false, closeButton: false })
    }
    const onOnline = () => {
      toast.dismiss(toastId)
      toastId = toast.success('Back Online...', { autoClose: 3000 })
    }
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    return () => {
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
    }
  }, [])

  return null
}
