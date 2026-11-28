'use client'

import styles from '@/styles/ui/header.module.scss'
import { useDarkTheme } from './useDarkTheme'

const STORAGE_KEY = 'hsb-theme'

const iconProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: false,
}

/**
 * Two-state light/dark icon button. Flips `<html data-theme>` and stores the choice in
 * localStorage['hsb-theme'] (read by /theme-init.js on the next load). The icon follows the theme
 * through CSS (sun while dark, moon while light), so the first paint is already correct.
 */
export function ThemeToggle() {
  const dark = useDarkTheme()

  function toggle() {
    const next = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      /* storage blocked: the theme still applies for this page view */
    }
  }

  return (
    <button type="button" className="icon-btn" onClick={toggle} aria-pressed={dark} title="Toggle dark theme">
      <span className="visually-hidden">Dark theme</span>
      <svg className={styles.themeSun} {...iconProps}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
      </svg>
      <svg className={styles.themeMoon} {...iconProps}>
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
      </svg>
    </button>
  )
}
