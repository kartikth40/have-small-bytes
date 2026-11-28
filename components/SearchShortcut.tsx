'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

const isTypingTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || target.closest('input, textarea, select') !== null
}

/**
 * Pressing `/` outside form fields focuses the header search field (see nav/HeaderSearch.tsx).
 * If the field is not on the page, it opens /search instead. Renders nothing.
 */
export function SearchShortcut() {
  const router = useRouter()

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return
      if (isTypingTarget(event.target)) return
      event.preventDefault()
      const input = document.querySelector<HTMLInputElement>('input[data-header-search]')
      if (input) {
        input.focus()
        input.select()
      } else {
        router.push('/search')
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [router])

  return null
}
