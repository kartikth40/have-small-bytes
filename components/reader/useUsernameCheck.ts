'use client'

import { useEffect, useState } from 'react'

import { RESERVED_USERNAMES, USERNAME_MAX, USERNAME_MIN, USERNAME_RESERVED_MESSAGE, USERNAME_TAKEN_MESSAGE, usernameKey } from '@/lib/username'

import { sendJson } from './formUtils'

export type UsernameStatus = 'idle' | 'checking' | 'available' | 'taken' | 'reserved'

const DEBOUNCE_MS = 400

/**
 * Live availability of a username while it is typed (debounced, stale answers dropped).
 * `current`: the Reader's saved name, which needs no check. The server re-checks on submit, so
 * this is guidance only. Too short or too long names stay `idle` (the field rules report them).
 */
export function useUsernameCheck(name: string, current?: string): UsernameStatus {
  const [result, setResult] = useState<{ key: string; status: UsernameStatus }>({ key: '', status: 'idle' })
  const trimmed = name.trim()
  const key = usernameKey(trimmed)
  const skip =
    trimmed.length < USERNAME_MIN ||
    trimmed.length > USERNAME_MAX ||
    (current !== undefined && key === usernameKey(current))
  const reserved = !skip && RESERVED_USERNAMES.has(key)

  useEffect(() => {
    if (skip || reserved) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setResult({ key, status: 'checking' })
      void sendJson<{ available?: boolean; reason?: string }>(
        `/api/user?username=${encodeURIComponent(trimmed)}`,
        'GET',
        undefined,
        { signal: controller.signal },
      ).then((res) => {
        if (controller.signal.aborted) return
        // On errors (rate limit, network) say nothing; the submit check still applies.
        if (!res.ok || typeof res.data?.available !== 'boolean') return setResult({ key, status: 'idle' })
        const status: UsernameStatus = res.data.available ? 'available' : res.data.reason === 'reserved' ? 'reserved' : 'taken'
        setResult({ key, status })
      })
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [key, trimmed, skip, reserved])

  if (skip) return 'idle'
  if (reserved) return 'reserved'
  return result.key === key ? result.status : 'idle'
}

/** Hint or error text for the username field. */
export function usernameStatusText(status: UsernameStatus): { error?: string; hint?: string } {
  if (status === 'taken') return { error: USERNAME_TAKEN_MESSAGE }
  if (status === 'reserved') return { error: USERNAME_RESERVED_MESSAGE }
  if (status === 'checking') return { hint: 'Checking availability…' }
  if (status === 'available') return { hint: '✓ Available' }
  return {}
}
