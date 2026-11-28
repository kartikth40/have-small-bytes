/**
 * Site settings and public author data (Requirements 2.14, 2.15).
 *
 * `users` read access is "self only", so a public read of the Editor needs `overrideAccess: true`.
 * That is the one privileged public read in the CAL. It is safe because the query selects only
 * name, bio, avatar and website, and the result goes through the `toAuthorView` whitelist
 * (no email, no social).
 *
 * Server-only module.
 */
import 'server-only'

import config from '@payload-config'
import { getPayload } from 'payload'

import { cached } from './cache'
import { toAuthorView, toMediaView, type MediaInput, type UserInput } from './dto'
import type { AuthorView, SiteSettingsView } from './types'

const SITE_REVALIDATE_SECONDS = 3600
/** No revalidation hook exists for `users`, so the author is refreshed by time. */
const AUTHOR_REVALIDATE_SECONDS = 600

type SiteSettingsDoc = {
  siteTitle?: string | null
  tagline?: string | null
  defaultOgImage?: MediaInput | string | number | null
  socialLinks?: { platform?: string | null; url?: string | null }[] | null
}

export async function getSiteSettings(): Promise<SiteSettingsView> {
  const read = cached(
    ['cal', 'site-settings'],
    ['site-settings'],
    async (): Promise<SiteSettingsView> => {
      const payload = await getPayload({ config })
      const doc = (await payload.findGlobal({
        slug: 'site-settings',
        depth: 1,
        overrideAccess: false,
      })) as unknown as SiteSettingsDoc
      return {
        siteTitle: doc.siteTitle ?? '',
        tagline: doc.tagline ?? null,
        defaultOgImage: toMediaView(doc.defaultOgImage),
        socialLinks: (doc.socialLinks ?? [])
          .filter((l): l is { platform: string; url: string } => Boolean(l.platform && l.url))
          .map((l) => ({ platform: l.platform, url: l.url })),
      }
    },
    SITE_REVALIDATE_SECONDS,
  )
  return read()
}

/** The single Editor's public profile: name, bio, avatar, website only. */
export async function getAuthor(): Promise<AuthorView> {
  const read = cached(
    ['cal', 'author'],
    ['author', 'site-settings'],
    async (): Promise<AuthorView> => {
      const payload = await getPayload({ config })
      const result = await payload.find({
        collection: 'users',
        limit: 1,
        pagination: false,
        depth: 1,
        select: { name: true, bio: true, avatar: true, website: true },
        overrideAccess: true,
      })
      const doc = result.docs[0] as unknown as UserInput | undefined
      return doc ? toAuthorView(doc) : { name: '' }
    },
    AUTHOR_REVALIDATE_SECONDS,
  )
  return read()
}
