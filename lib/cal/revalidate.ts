/**
 * Revalidation plan and applier (Requirements 1.6, 4.16, 4.17; design section 2).
 * `planRevalidation` is pure: it only maps documents to paths and tags.
 * Relationship ids are turned into slugs by the caller (see collections/hooks/revalidate.ts)
 * and passed in `resolved`. Populated relationships carrying a `slug` are used as a fallback.
 *
 * Server-only module.
 */
// No 'server-only' import: loaded by the Payload CLI (plain Node ESM).
// `.js` extension required: the Payload CLI loads this file as plain Node ESM (via payload.config.ts),
// and Node cannot resolve `next/cache` without it because the `next` package has no exports map.
import { revalidatePath, revalidateTag } from 'next/cache.js'

export type RevalidateKind =
  | 'posts'
  | 'categories'
  | 'tags'
  | 'redirects'
  | 'site-settings'
  | 'home-curation'

export type RevalidateDoc = Record<string, unknown> | null | undefined

export type RevalidatePathTarget = { path: string; type?: 'page' | 'layout' }

export type RevalidatePlan = { paths: RevalidatePathTarget[]; tags: string[] }

export type ResolvedRefs = {
  /** Category id -> [its slug, parent slug, ...ancestor slugs]. */
  categories?: Record<string, string[]>
  /** Tag id -> slug. */
  tags?: Record<string, string>
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null)

const refKey = (v: unknown): string | null => {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'object') {
    const id = (v as { id?: unknown }).id
    return id === undefined || id === null ? null : String(id)
  }
  return String(v)
}

/** Category slugs for a post/category reference: itself plus ancestors. */
function categoryChain(ref: unknown, resolved: ResolvedRefs | undefined): string[] {
  const key = refKey(ref)
  const fromResolved = key === null ? undefined : resolved?.categories?.[key]
  if (fromResolved) return fromResolved
  if (typeof ref === 'object' && ref !== null) {
    const chain: string[] = []
    let current: unknown = ref
    for (let i = 0; i < 5 && typeof current === 'object' && current !== null; i += 1) {
      const slug = str((current as { slug?: unknown }).slug)
      if (slug) chain.push(slug)
      current = (current as { parent?: unknown }).parent
    }
    return chain
  }
  return []
}

function tagSlug(ref: unknown, resolved: ResolvedRefs | undefined): string | null {
  const key = refKey(ref)
  const fromResolved = key === null ? undefined : resolved?.tags?.[key]
  if (fromResolved) return fromResolved
  if (typeof ref === 'object' && ref !== null) return str((ref as { slug?: unknown }).slug)
  return null
}

const unique = <T>(items: T[]): T[] => Array.from(new Set(items))

/**
 * True when the change involves a published state: published, unpublished,
 * or changed while published. Drafts that were never published do not count.
 */
export function involvesPublishedState(doc: RevalidateDoc, previousDoc: RevalidateDoc): boolean {
  if (doc?._status === 'published') return true
  if (previousDoc?._status === 'published') return true
  // Deleted drafts of a post that was published once.
  return Boolean(doc?.firstPublishedAt) && doc?._status !== 'published' && previousDoc === undefined
}

function categoryPaths(slug: string): RevalidatePathTarget[] {
  return [{ path: `/category/${slug}` }, { path: '/category/[slug]/page/[n]', type: 'page' }]
}

function tagPaths(slug: string): RevalidatePathTarget[] {
  return [{ path: `/tag/${slug}` }, { path: '/tag/[slug]/page/[n]', type: 'page' }]
}

function planPost(doc: RevalidateDoc, previousDoc: RevalidateDoc, resolved?: ResolvedRefs): RevalidatePlan {
  const paths: RevalidatePathTarget[] = [{ path: '/' }, { path: '/feed.xml' }, { path: '/sitemap.xml' }]
  const tags = ['posts', 'home', 'feed', 'sitemap']

  for (const slug of unique([str(doc?.slug), str(previousDoc?.slug)].filter((s): s is string => s !== null))) {
    paths.push({ path: `/post/${slug}` })
    tags.push(`post:${slug}`)
  }

  const categorySlugs = unique([
    ...categoryChain(doc?.category, resolved),
    ...categoryChain(previousDoc?.category, resolved),
  ])
  if (categorySlugs.length > 0) tags.push('categories')
  for (const slug of categorySlugs) {
    paths.push(...categoryPaths(slug))
    tags.push(`category:${slug}`)
  }

  const tagSlugs = unique(
    [...((doc?.tags as unknown[] | undefined) ?? []), ...((previousDoc?.tags as unknown[] | undefined) ?? [])]
      .map((t) => tagSlug(t, resolved))
      .filter((s): s is string => s !== null),
  )
  if (tagSlugs.length > 0) tags.push('tags')
  for (const slug of tagSlugs) {
    paths.push(...tagPaths(slug))
    tags.push(`tag:${slug}`)
  }

  return { paths, tags }
}

function planCategory(doc: RevalidateDoc, previousDoc: RevalidateDoc, resolved?: ResolvedRefs): RevalidatePlan {
  const paths: RevalidatePathTarget[] = [{ path: '/' }, { path: '/sitemap.xml' }]
  const tags = ['categories', 'posts', 'home', 'sitemap']
  const slugs = unique([
    ...categoryChain(doc, resolved),
    ...categoryChain(previousDoc, resolved),
    ...[str(doc?.slug), str(previousDoc?.slug)].filter((s): s is string => s !== null),
  ])
  for (const slug of slugs) {
    paths.push(...categoryPaths(slug))
    tags.push(`category:${slug}`)
  }
  return { paths, tags }
}

function planTag(doc: RevalidateDoc, previousDoc: RevalidateDoc): RevalidatePlan {
  const paths: RevalidatePathTarget[] = [{ path: '/sitemap.xml' }]
  const tags = ['tags', 'posts', 'sitemap']
  const slugs = unique([str(doc?.slug), str(previousDoc?.slug)].filter((s): s is string => s !== null))
  for (const slug of slugs) {
    paths.push(...tagPaths(slug))
    tags.push(`tag:${slug}`)
  }
  return { paths, tags }
}

/**
 * Pure. Returns the paths and tags to expire for a change to `doc`
 * (`previousDoc` is the document before the change, when known).
 */
export function planRevalidation(
  kind: RevalidateKind,
  doc: RevalidateDoc,
  previousDoc: RevalidateDoc,
  resolved?: ResolvedRefs,
): RevalidatePlan {
  switch (kind) {
    case 'posts':
      return planPost(doc, previousDoc, resolved)
    case 'categories':
      return planCategory(doc, previousDoc, resolved)
    case 'tags':
      return planTag(doc, previousDoc)
    case 'redirects':
      return { paths: [], tags: ['redirects'] }
    case 'site-settings':
      // `posts` and `sitemap` too: the feature switches (show demo posts) change which articles are public.
      return {
        paths: [{ path: '/' }, { path: '/feed.xml' }],
        tags: ['site-settings', 'home', 'feed', 'posts', 'sitemap', 'categories', 'tags'],
      }
    case 'home-curation':
      return { paths: [{ path: '/' }], tags: ['home'] }
  }
}

/** Applies a plan. Tags expire immediately (Next 16 two-argument form). */
export function applyRevalidation(plan: RevalidatePlan): void {
  for (const target of plan.paths) {
    if (target.type) revalidatePath(target.path, target.type)
    else revalidatePath(target.path)
  }
  for (const tag of unique(plan.tags)) {
    revalidateTag(tag, { expire: 0 })
  }
}

export function revalidateAll(
  kind: RevalidateKind,
  doc: RevalidateDoc,
  previousDoc: RevalidateDoc,
  resolved?: ResolvedRefs,
): RevalidatePlan {
  const plan = planRevalidation(kind, doc, previousDoc, resolved)
  applyRevalidation(plan)
  return plan
}
