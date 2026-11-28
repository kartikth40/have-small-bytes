import { ValidationError } from 'payload'
import type { CollectionBeforeChangeHook } from 'payload'

import { checkPublishable, publishFailureMessage, type MediaAltInfo, type PublishRule } from '../../lib/publishChecklist'
import { collectContentMediaIds, toMediaId, type MediaId } from '../../lib/mediaRefs'
import { lexicalToText } from '../../lib/lexicalText'
import { countWords } from '../../lib/readingTime'

/** Admin field each rule is reported on, so the Admin_Panel can mark the field. */
const RULE_FIELD: Record<PublishRule, string> = {
  'cover-image': 'coverImage',
  'cover-alt': 'coverImage',
  excerpt: 'excerpt',
  category: 'category',
  'content-alt': 'content',
  'reading-time': 'content',
  'slug-unique': 'slug',
}

const RULE_MESSAGE: Record<PublishRule, string> = {
  'cover-image': 'A cover image is required to publish',
  'cover-alt': 'The cover image needs alt text or must be marked decorative',
  excerpt: 'An excerpt is required to publish',
  category: 'A category is required to publish',
  'content-alt': 'Every image in the body needs alt text or must be marked decorative',
  'reading-time': 'The body needs some text to publish',
  'slug-unique': 'Slug is already in use',
}

/**
 * `beforeChange`: Publish_Checklist (4.7, 4.13 to 4.15). Runs only when the incoming `_status`
 * is `published`, which includes the scheduled-publish job's Local API update. Must run after
 * the hook that computes `readingTime`. Throws a `ValidationError` naming the failed rules.
 */
export const publishChecklist: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  // `beforeChange` args carry no `id`; on update it is on the original document.
  const id = (originalDoc as { id?: number | string } | undefined)?.id
  if (!data || data._status !== 'published') return data

  const merged = { ...(originalDoc ?? {}), ...data } as Record<string, unknown>
  const content = merged.content

  const ids: MediaId[] = []
  const coverId = toMediaId(merged.coverImage)
  if (coverId !== undefined) ids.push(coverId)
  ids.push(...collectContentMediaIds(content))

  const media = new Map<string, MediaAltInfo>()
  if (ids.length > 0) {
    const found = await req.payload.find({
      collection: 'media',
      where: { id: { in: ids } },
      limit: 0,
      pagination: false,
      depth: 0,
      select: { alt: true, decorative: true },
      overrideAccess: true,
      req,
    })
    for (const doc of found.docs as unknown as Array<{ id: MediaId; alt?: unknown; decorative?: unknown }>) {
      media.set(String(doc.id), { alt: doc.alt, decorative: doc.decorative })
    }
  }

  const slug = typeof merged.slug === 'string' ? merged.slug : ''
  let slugTaken = false
  if (slug !== '') {
    const same = await req.payload.find({
      collection: 'posts',
      where:
        id === undefined
          ? { slug: { equals: slug } }
          : { and: [{ slug: { equals: slug } }, { id: { not_equals: id } }] },
      limit: 1,
      depth: 0,
      draft: false,
      select: { slug: true },
      overrideAccess: true,
      req,
    })
    slugTaken = same.totalDocs > 0
  }

  // `readingTime()` never returns less than 1, so an empty body is detected from the word count.
  const hasWords = countWords(lexicalToText(content)) > 0
  const failed = checkPublishable(
    {
      coverImage: merged.coverImage,
      excerpt: merged.excerpt,
      category: merged.category,
      content,
      readingTime: hasWords ? merged.readingTime : 0,
    },
    { media, slugTaken },
  )
  if (failed.length === 0) return data

  req.payload.logger.warn({ msg: `publish-checklist-failed: ${slug || String(id ?? 'new')}: ${failed.join(', ')}` })

  const error = new ValidationError(
    {
      collection: 'posts',
      id,
      errors: failed.map((rule) => ({ label: rule, message: RULE_MESSAGE[rule], path: RULE_FIELD[rule] })),
      req,
    },
    req.t,
  )
  // Payload builds "The following fields are invalid: ..."; the design wants the rule names in the message.
  error.message = publishFailureMessage(failed)
  throw error
}
