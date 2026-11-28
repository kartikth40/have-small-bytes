'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, type FocusEvent } from 'react'

/**
 * Open/close state for a header disclosure (Topics panel, mobile drawer).
 * Closes on Escape (focus returns to the button), outside pointer press, focus leaving the root
 * and navigation. "Navigation" is derived: the state stores the pathname the panel was opened on,
 * so a different pathname reads as closed without any setState inside an effect body.
 */
export function useDisclosure() {
  const pathname = usePathname() ?? ''
  const [openedOn, setOpenedOn] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const open = openedOn === pathname

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpenedOn(null)
      buttonRef.current?.focus()
    }
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && rootRef.current?.contains(event.target)) return
      setOpenedOn(null)
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open])

  function toggle() {
    setOpenedOn((current) => (current === pathname ? null : pathname))
  }

  function close() {
    setOpenedOn(null)
  }

  /** Focus moved to an element outside the root (keyboard tabbing away). */
  function onBlur(event: FocusEvent<HTMLElement>) {
    const next = event.relatedTarget
    if (next instanceof Node && !event.currentTarget.contains(next)) setOpenedOn(null)
  }

  return { pathname, open, toggle, close, onBlur, rootRef, buttonRef }
}
