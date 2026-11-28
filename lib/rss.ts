/**
 * RSS 2.0 builder (Requirements 7.10, 7.11). Pure: no Payload, no Next imports.
 * Every text value is escaped, so titles containing & < > " ' round-trip through an XML parser.
 */

export const RSS_MAX_ITEMS = 20

export type RssSite = {
  title: string
  description: string
  /** Absolute site URL, for example `https://example.org/`. */
  link: string
  /** Absolute URL of the feed itself (optional, adds an atom:link rel=self). */
  feedUrl?: string
  language?: string
}

export type RssItem = {
  title: string
  /** Absolute article URL. Also used as the guid. */
  link: string
  /** The excerpt. */
  description: string | null
  /** ISO 8601. Items without a valid date get no pubDate. */
  publishedAt: string | null
}

// XML 1.0 forbids these control characters even when escaped.
const INVALID_XML_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g

export function escapeXml(value: string): string {
  return value
    .replace(INVALID_XML_CHARS, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** RFC 822 date in GMT, for example `Tue, 03 Jun 2025 09:39:21 GMT`. Returns null for an invalid date. */
export function toRfc822(iso: string | null): string | null {
  if (iso === null) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d.toUTCString()
}

const time = (iso: string | null): number => {
  if (iso === null) return Number.NEGATIVE_INFINITY
  const t = Date.parse(iso)
  return Number.isNaN(t) ? Number.NEGATIVE_INFINITY : t
}

function itemXml(item: RssItem): string {
  const parts = [
    `<title>${escapeXml(item.title)}</title>`,
    `<link>${escapeXml(item.link)}</link>`,
    `<guid isPermaLink="true">${escapeXml(item.link)}</guid>`,
  ]
  if (item.description) parts.push(`<description>${escapeXml(item.description)}</description>`)
  const pubDate = toRfc822(item.publishedAt)
  if (pubDate) parts.push(`<pubDate>${pubDate}</pubDate>`)
  return `<item>${parts.join('')}</item>`
}

/** Newest first, at most 20 items. */
export function buildRss(site: RssSite, items: readonly RssItem[]): string {
  const newest = [...items].sort((a, b) => time(b.publishedAt) - time(a.publishedAt) || 0).slice(0, RSS_MAX_ITEMS)
  const lastBuild = toRfc822(newest[0]?.publishedAt ?? null)

  const channel = [
    `<title>${escapeXml(site.title)}</title>`,
    `<link>${escapeXml(site.link)}</link>`,
    `<description>${escapeXml(site.description)}</description>`,
    `<language>${escapeXml(site.language ?? 'en')}</language>`,
  ]
  if (lastBuild) channel.push(`<lastBuildDate>${lastBuild}</lastBuildDate>`)
  if (site.feedUrl) {
    channel.push(`<atom:link href="${escapeXml(site.feedUrl)}" rel="self" type="application/rss+xml"/>`)
  }

  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">' +
    `<channel>${channel.join('')}${newest.map(itemXml).join('')}</channel>` +
    '</rss>'
  )
}
