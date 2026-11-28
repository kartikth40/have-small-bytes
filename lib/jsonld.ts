import type { MediaView, PostView, AuthorView } from '@/lib/cal/types'
import { absoluteUrl } from '@/lib/site'
import { pickSocialImage } from '@/lib/metadata'

/**
 * Pure JSON-LD builders. Only BlogPosting, WebSite and BreadcrumbList are emitted (7.4).
 * Builders throw when a required property is empty, so a page never ships an invalid block.
 */

export type JsonLdObject = Record<string, unknown>

function required(value: string | null | undefined, name: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`JSON-LD: ${name} is required`)
  return value
}

function iso(value: string | null | undefined, name: string): string {
  const raw = required(value, name)
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) throw new Error(`JSON-LD: ${name} is not a valid date`)
  return date.toISOString()
}

/** Serialises a JSON-LD object for a script element. `<` becomes \u003c. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}

export type BlogPostingInput = {
  post: PostView
  /** Path of the article, for example `/post/my-slug`. */
  path: string
  siteName: string
  /** Editor's public name. */
  author: Pick<AuthorView, 'name' | 'website'>
  /** `site-settings.defaultOgImage`, the last image fallback. */
  siteDefaultImage?: MediaView | null
  base?: string
}

export function blogPostingLd(input: BlogPostingInput): JsonLdObject {
  const { post, path, siteName, author, siteDefaultImage = null, base } = input
  const image = pickSocialImage(post.seo.image, post.cover, siteDefaultImage)
  const published = iso(post.publishedAt, 'datePublished')
  const authorName = required(author.name, 'author')
  const authorNode: JsonLdObject = { '@type': 'Person', name: authorName }
  if (author.website) authorNode.url = author.website
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: required(post.seo.metaTitle || post.title, 'headline'),
    ...(post.excerpt ? { description: post.excerpt } : {}),
    mainEntityOfPage: absoluteUrl(path, base),
    url: absoluteUrl(path, base),
    image: absoluteUrl(required(image?.src, 'image'), base),
    datePublished: published,
    dateModified: post.updatedAt ? iso(post.updatedAt, 'dateModified') : published,
    author: authorNode,
    publisher: { '@type': 'Organization', name: required(siteName, 'publisher') },
  }
}

export function websiteLd(input: { siteName: string; description?: string | null; base?: string }): JsonLdObject {
  const { siteName, description, base } = input
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: required(siteName, 'name'),
    url: absoluteUrl('/', base),
    ...(description ? { description } : {}),
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${absoluteUrl('/search', base)}?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
  }
}

/** `items` run from Home to the current page. Positions start at 1. */
export function breadcrumbLd(items: ReadonlyArray<{ name: string; path: string }>, base?: string): JsonLdObject {
  if (items.length === 0) throw new Error('JSON-LD: breadcrumb items are required')
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: required(item.name, 'breadcrumb name'),
      item: absoluteUrl(item.path, base),
    })),
  }
}
