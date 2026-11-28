/**
 * `/sitemap.xml` (Requirements 1.9, 7.7 to 7.9). Any database error propagates, so Next answers 500
 * and no partial sitemap is served.
 */
import type { MetadataRoute } from 'next'

import { listPublishedForSitemap } from '@/lib/cal'
import { config } from '@/lib/config'
import { buildSitemap } from '@/lib/sitemap'

// No database exists at build time, so the sitemap must not be prerendered.
export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const data = await listPublishedForSitemap()
  return buildSitemap(config.siteUrl, data)
}
