/**
 * Tag readers of the Content_Access_Layer (Requirements 1.9, 6.7, 6.8).
 * Public reads use `overrideAccess: false`.
 *
 * Server-only module.
 */
import 'server-only'

import config from '@payload-config'
import { getPayload } from 'payload'

import { cached } from './cache'
import { toTagView, type TagInput } from './dto'
import type { TagDetail } from './types'

const TAG_REVALIDATE_SECONDS = 3600

/** Tag by slug with the number of published articles that carry it. */
export async function getTagBySlug(slug: string): Promise<TagDetail | null> {
  const read = cached(
    ['cal', 'tag', slug],
    ['tags', `tag:${slug}`, 'posts'],
    async (): Promise<TagDetail | null> => {
      const payload = await getPayload({ config })
      const found = await payload.find({
        collection: 'tags',
        where: { slug: { equals: slug } },
        limit: 1,
        pagination: false,
        depth: 0,
        overrideAccess: false,
      })
      const tag = toTagView(found.docs[0] as unknown as TagInput | undefined)
      if (!tag) return null
      // Posts read access limits the count to published articles.
      const counted = await payload.count({
        collection: 'posts',
        where: { tags: { equals: tag.id } },
        overrideAccess: false,
      })
      return { ...tag, publishedCount: counted.totalDocs }
    },
    TAG_REVALIDATE_SECONDS,
  )
  return read()
}
