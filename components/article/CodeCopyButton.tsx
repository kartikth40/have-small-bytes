'use client'

import { useEffect, useRef, useState } from 'react'
import { toast } from 'react-toastify'

/**
 * Copy button in the code-block top bar. The icon is an inline SVG with no text, so the rendered
 * text of the block is unchanged. Styled by styles/rich-text.scss.
 */
export function CodeCopyButton({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
    } catch {
      toast.error('Could not copy to your clipboard')
      return
    }
    toast.success('copied to your clipboard', { autoClose: 1000 })
    setCopied(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 1500)
  }

  return (
    <button
      type="button"
      className={`rt-code__copy${copied ? ' rt-code__copy--copied' : ''}`}
      aria-label="Copy code to clipboard"
      onClick={() => void copy()}
    >
      {copied ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <rect x="9" y="9" width="12" height="12" rx="2" />
          <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
        </svg>
      )}
    </button>
  )
}
