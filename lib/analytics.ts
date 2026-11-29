/**
 * Google Analytics 4 helpers for client components. Every call is a no-op when GA is not loaded
 * (no measurement ID, the Editor's own browser, ad blockers), so callers never check.
 *
 * Event names follow GA4's recommended events where one exists (`sign_up`, `login`, `share`) so
 * they appear in the standard reports. Never pass personal data (emails, names, comment text).
 */

type Gtag = (...args: unknown[]) => void

function gtag(): Gtag | null {
  if (typeof window === 'undefined') return null
  const fn = (window as unknown as { gtag?: Gtag }).gtag
  return typeof fn === 'function' ? fn : null
}

export type AnalyticsEvent =
  | { name: 'sign_up'; params?: { method: 'email' } }
  | { name: 'login'; params?: { method: 'email' } }
  | { name: 'like'; params: { post_id: string; liked: boolean; location: 'article' | 'card' } }
  | { name: 'comment'; params: { post_id: string; reply: boolean } }
  | { name: 'share'; params: { item_id: string; method: string; content_type: 'article' } }
  | { name: 'support_click'; params: { location: 'article' | 'footer' | 'panel' } }

export function track(event: AnalyticsEvent): void {
  gtag()?.('event', event.name, event.params ?? {})
}

/** Called by components/Analytics.tsx when the sign-in state is known or changes. */
export function setAnalyticsUser(analyticsId: string | null): void {
  const fn = gtag()
  if (!fn) return
  // `user_id` is a pseudonymous id (HMAC of the reader id), never the email or name.
  fn('set', { user_id: analyticsId ?? undefined })
  fn('set', 'user_properties', { signed_in: analyticsId ? 'yes' : 'no' })
}
