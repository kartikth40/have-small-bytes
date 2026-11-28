import type { Metadata } from 'next'
import type { MediaView, PostView } from '@/lib/cal/types'
import { absoluteUrl, canonicalFor } from '@/lib/site'

/** Metadata builders. The social image is the Stored_Image as is, no crop (D-18, 7.16). */

/** First present of `seo.image`, cover, site default. Returns null only when all are absent. */
export function pickSocialImage(
  seoImage: MediaView | null | undefined,
  cover: MediaView | null | undefined,
  siteDefault: MediaView | null | undefined,
): MediaView | null {
  return seoImage ?? cover ?? siteDefault ?? null
}

export type PageMetadataInput = {
  title: string
  description?: string | null
  /** Path of the page, for example `/category/ai`. Query and fragment are dropped. */
  path: string
  image?: MediaView | null
  siteName?: string
  /** `noindex` when true. */
  noindex?: boolean
  type?: 'website' | 'article'
  publishedTime?: string | null
  modifiedTime?: string | null
  base?: string
}

export function buildMetadata(input: PageMetadataInput): Metadata {
  const { title, path, image, siteName, noindex, type = 'website', base } = input
  const description = input.description?.trim() ? input.description : undefined
  const url = canonicalFor(path, base)
  const images = image
    ? [
        {
          url: absoluteUrl(image.src, base),
          ...(image.width ? { width: image.width } : {}),
          ...(image.height ? { height: image.height } : {}),
          ...(image.alt ? { alt: image.alt } : {}),
        },
      ]
    : undefined

  return {
    title,
    ...(description ? { description } : {}),
    alternates: { canonical: url },
    robots: noindex ? { index: false, follow: true } : { index: true, follow: true },
    openGraph: {
      type,
      title,
      ...(description ? { description } : {}),
      url,
      ...(siteName ? { siteName } : {}),
      ...(images ? { images } : {}),
      ...(type === 'article' && input.publishedTime ? { publishedTime: input.publishedTime } : {}),
      ...(type === 'article' && input.modifiedTime ? { modifiedTime: input.modifiedTime } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      ...(description ? { description } : {}),
      ...(images ? { images } : {}),
    },
  }
}

/** Article metadata. Empty seo title or description fall back to the title and excerpt (2.10, 7.12). */
export function articleMetadata(
  post: PostView,
  path: string,
  opts: { siteDefaultImage?: MediaView | null; siteName?: string; noindex?: boolean; base?: string } = {},
): Metadata {
  const title = post.seo.metaTitle?.trim() ? post.seo.metaTitle : post.title
  const description = post.seo.metaDescription?.trim() ? post.seo.metaDescription : post.excerpt
  return buildMetadata({
    title,
    description,
    path,
    image: pickSocialImage(post.seo.image, post.cover, opts.siteDefaultImage),
    siteName: opts.siteName,
    noindex: opts.noindex,
    type: 'article',
    publishedTime: post.publishedAt,
    modifiedTime: post.updatedAt,
    base: opts.base,
  })
}
