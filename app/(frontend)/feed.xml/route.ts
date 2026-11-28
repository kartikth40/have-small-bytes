/**
 * RSS 2.0 feed of the 20 newest published articles (Requirements 7.10, 7.11).
 * Data comes from the tag-cached Content_Access_Layer, so rendering is cheap. Errors propagate (HTTP 500).
 */
import { NextResponse } from 'next/server'

import { getSiteSettings, listFeedPosts } from '@/lib/cal'
import { config } from '@/lib/config'
import { buildRss } from '@/lib/rss'

// No database exists at build time, so the feed must not be prerendered.
export const dynamic = 'force-dynamic'

export async function GET(): Promise<NextResponse> {
  const [settings, posts] = await Promise.all([getSiteSettings(), listFeedPosts(20)])
  const absolute = (path: string): string => new URL(path, config.siteUrl).toString()

  const xml = buildRss(
    {
      title: settings.siteTitle,
      description: settings.tagline ?? settings.siteTitle,
      link: absolute('/'),
      feedUrl: absolute('/feed.xml'),
    },
    posts.map((post) => ({
      title: post.title,
      link: absolute(`/post/${encodeURIComponent(post.slug)}`),
      description: post.excerpt,
      publishedAt: post.publishedAt,
    })),
  )

  return new NextResponse(xml, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  })
}
