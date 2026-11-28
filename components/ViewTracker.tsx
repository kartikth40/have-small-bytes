'use client'

import { useEffect } from 'react'

import { apiRequest } from './comments/api'

/** Sends one view per tab and article; `sessionStorage` holds the marker. Renders nothing. */
export function ViewTracker({ postId }: { postId: string }) {
  useEffect(() => {
    const key = `hsb:viewed:${postId}`
    try {
      if (window.sessionStorage.getItem(key)) return
      window.sessionStorage.setItem(key, '1')
    } catch {
      // Storage blocked: skip counting rather than count every render.
      return
    }
    void apiRequest('POST', '/api/views', { postId })
  }, [postId])

  return null
}
