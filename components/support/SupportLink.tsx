'use client'

import type { ReactNode } from 'react'

import { track } from '@/lib/analytics'

export type SupportLocation = 'article' | 'footer' | 'panel'

/** Coffee cup, 1em, stroke = currentColor. */
export function CoffeeIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9z" />
      <path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16" />
      <path d="M8 3c-.6.8-.6 1.7 0 2.5M12 3c-.6.8-.6 1.7 0 2.5" />
    </svg>
  )
}

/**
 * External "Buy me a coffee" link: new tab, no referrer details beyond the origin, and a GA
 * `support_click` event with where it was clicked. A plain link on purpose: no third-party widget
 * script, so no CSP change, no extra JavaScript and no tracking by the platform on our pages.
 */
export function SupportLink({
  url,
  location,
  className,
  children,
}: {
  url: string
  location: SupportLocation
  className?: string
  children: ReactNode
}) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener"
      referrerPolicy="strict-origin-when-cross-origin"
      className={className}
      onClick={() => track({ name: 'support_click', params: { location } })}
    >
      {children}
    </a>
  )
}
