/**
 * Pure sitemap builder (Requirements 1.9, 7.7, 7.8). No Payload or Next imports.
 * Entries: the home page, every published article, every category with published articles in itself
 * or its descendants, and every tag with at least 2 published articles. The data reader applies those
 * category and tag filters; this builder only turns slugs into absolute URLs.
 */

export type SitemapUrl = { url: string; lastModified?: string }

export type SitemapInput = {
  posts: readonly { slug: string; lastModified: string | null }[]
  categories: readonly { slug: string; lastModified: string | null }[]
  tags: readonly { slug: string; lastModified: string | null }[]
}

/** Minimum published articles for a tag page to be indexable and listed (Requirement 1.9). */
export const MIN_TAG_ARTICLES = 2

const absolute = (siteUrl: string, path: string): string => new URL(path, siteUrl).toString()

const isoOrUndefined = (value: string | null): string | undefined => {
  if (value === null) return undefined
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString()
}

const newest = (dates: (string | undefined)[]): string | undefined =>
  dates.reduce<string | undefined>((best, d) => (d !== undefined && (best === undefined || d > best) ? d : best), undefined)

export function buildSitemap(siteUrl: string, input: SitemapInput): SitemapUrl[] {
  const entry = (path: string, lastModified: string | null): SitemapUrl => {
    const lastmod = isoOrUndefined(lastModified)
    return lastmod === undefined ? { url: absolute(siteUrl, path) } : { url: absolute(siteUrl, path), lastModified: lastmod }
  }

  const home = newest(input.posts.map((p) => isoOrUndefined(p.lastModified)))
  const out: SitemapUrl[] = [home === undefined ? { url: absolute(siteUrl, '/') } : { url: absolute(siteUrl, '/'), lastModified: home }]
  for (const p of input.posts) out.push(entry(`/post/${encodeURIComponent(p.slug)}`, p.lastModified))
  for (const c of input.categories) out.push(entry(`/category/${encodeURIComponent(c.slug)}`, c.lastModified))
  for (const t of input.tags) out.push(entry(`/tag/${encodeURIComponent(t.slug)}`, t.lastModified))
  return out
}
