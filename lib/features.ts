/**
 * Effective feature switches = upper limit from flags.env / environment (lib/config.ts)
 * AND the Editor's switch in the Admin_Panel (Site settings -> Features).
 *
 * Plain module (no server-only import, relative imports only): the Payload access rules call
 * `resolveFeatures(req.payload)`, Next.js code calls `getFeatures()` from lib/cal.
 *
 * The admin switches are read from the `site-settings` global and kept in memory for 30 s.
 * Saving Site settings clears that copy at once (`invalidateFeatures`, globals/SiteSettings.ts).
 * If the read fails, every allowed feature counts as on, except demo posts (off).
 */
import type { Payload } from 'payload'

import { config } from './config'
import { log } from './log'

export type Features = {
  readers: boolean
  comments: boolean
  likes: boolean
  notifications: boolean
  showDemoPosts: boolean
}

export type FeatureSwitches = Partial<Record<keyof Features, boolean | null>>

/** Admin switch defaults when nothing is stored yet. */
export const SWITCH_DEFAULTS: Features = {
  readers: true,
  comments: true,
  likes: true,
  notifications: true,
  showDemoPosts: false,
}

const TTL_MS = 30_000
let memo: { at: number; value: Features } | null = null

export function invalidateFeatures(): void {
  memo = null
}

/** Pure combination of the upper limits (config) and the admin switches. */
export function combineFeatures(switches: FeatureSwitches | null | undefined): Features {
  const on = (key: keyof Features): boolean => {
    const v = switches?.[key]
    return typeof v === 'boolean' ? v : SWITCH_DEFAULTS[key]
  }
  const readers = config.features.readers && on('readers')
  return {
    readers,
    comments: readers && config.features.comments && on('comments'),
    likes: readers && config.features.likes && on('likes'),
    notifications: readers && config.features.notifications && on('notifications'),
    showDemoPosts: config.showDemoPosts && on('showDemoPosts'),
  }
}

export async function resolveFeatures(payload: Payload): Promise<Features> {
  if (memo && Date.now() - memo.at < TTL_MS) return memo.value
  let value: Features
  try {
    const doc = (await payload.findGlobal({ slug: 'site-settings', depth: 0, overrideAccess: true })) as {
      features?: FeatureSwitches | null
    }
    value = combineFeatures(doc.features)
  } catch (error) {
    // Logged at most every 30 s (the memo below), so a database outage does not flood the log.
    log.error('features', 'site settings unreadable, using defaults', error)
    value = combineFeatures(null)
  }
  memo = { at: Date.now(), value }
  return value
}
