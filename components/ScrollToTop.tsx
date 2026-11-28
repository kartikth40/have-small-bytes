'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'

/** Jumps to the top of the page on every route change. Renders nothing. */
export function ScrollToTop() {
  const pathname = usePathname()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return null
}
