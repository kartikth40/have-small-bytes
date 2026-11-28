/** `/robots.txt`. The base URL comes from configuration (Requirement 7.14). */
import type { MetadataRoute } from 'next'

import { config } from '@/lib/config'

export const dynamic = 'force-dynamic'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // /search is left crawlable on purpose: its pages carry `noindex`, which crawlers can read only if they may fetch it.
      disallow: ['/admin', '/api/', '/draft/', '/live-preview/', '/auth/', '/reader/'],
    },
    sitemap: new URL('/sitemap.xml', config.siteUrl).toString(),
  }
}
