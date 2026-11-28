'use client'

import { useSyncExternalStore } from 'react'

// The theme lives on <html data-theme>, set by /theme-init.js before paint and by ThemeToggle.
const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}
const getSnapshot = () => document.documentElement.dataset.theme === 'dark'
const getServerSnapshot = () => false

/** True while `<html data-theme="dark">`. Re-renders when the attribute changes. */
export function useDarkTheme(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
