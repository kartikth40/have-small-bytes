'use client'

import { useSession } from 'next-auth/react'
import Script from 'next/script'
import { useEffect, useRef } from 'react'

import { setAnalyticsUser } from '@/lib/analytics'

type Gtag = (...args: unknown[]) => void
type GaWindow = Window & { dataLayer?: unknown[]; gtag?: Gtag }

/**
 * Creates the standard gtag command queue once (`js` first). gtag.js, loaded below, replays it.
 * gtag.js needs the real `arguments` object in the queue, not an array.
 */
function ensureGtag(): Gtag {
  const w = window as GaWindow
  if (!w.gtag) {
    w.dataLayer = w.dataLayer ?? []
    w.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      w.dataLayer?.push(arguments)
    }
    w.gtag('js', new Date())
  }
  return w.gtag
}

/**
 * Sends the GA4 `config` (and with it the first page view) once the sign-in state is known, so
 * every hit carries `signed_in` and, for readers, a pseudonymous `user_id`. Later sign-ins and
 * sign-outs update both without a reload. App Router navigations are counted by GA4's enhanced
 * measurement ("page changes based on browser history events", on by default).
 */
function useConfigure(gaId: string, analyticsId: string | null, ready: boolean) {
  const configured = useRef(false)
  useEffect(() => {
    if (!ready) return
    const gtag = ensureGtag()
    if (!configured.current) {
      configured.current = true
      gtag('config', gaId, {
        user_id: analyticsId ?? undefined,
        user_properties: { signed_in: analyticsId ? 'yes' : 'no' },
      })
      return
    }
    setAnalyticsUser(analyticsId)
  }, [gaId, analyticsId, ready])
}

function WithSession({ gaId }: { gaId: string }) {
  const { data, status } = useSession()
  const analyticsId = (data as { analyticsId?: string } | null)?.analyticsId ?? null
  useConfigure(gaId, status === 'authenticated' ? analyticsId : null, status !== 'loading')
  return null
}

function WithoutSession({ gaId }: { gaId: string }) {
  useConfigure(gaId, null, true)
  return null
}

/**
 * GA4 loader. `readers`: whether NextAuth's SessionProvider is mounted (reader features on).
 * Rendered only when a measurement ID is set and the visitor is not the Editor (app layout).
 */
export function Analytics({ gaId, readers }: { gaId: string; readers: boolean }) {
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
      {readers ? <WithSession gaId={gaId} /> : <WithoutSession gaId={gaId} />}
    </>
  )
}
