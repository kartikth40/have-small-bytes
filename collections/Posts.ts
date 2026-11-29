import type {
  CollectionBeforeChangeHook,
  CollectionBeforeValidateHook,
  CollectionConfig,
  FieldHook,
} from 'payload'

import { hsbEditor } from '../blocks/lexical'
import { config } from '../lib/config'
import { lexicalToText } from '../lib/lexicalText'
import { readingTime } from '../lib/readingTime'
import { slugify, validateSlug, SLUG_MAX_LENGTH } from '../lib/slug'
import {
  EXCERPT_MAX,
  SOURCE_LABEL_MAX,
  SOURCE_NOTE_MAX,
  SOURCES_MAX,
  isAbsoluteHttpUrl,
  resolveTags,
  validateExcerpt,
} from '../lib/validators'

import { isEditor, isEditorField } from './access/isEditor'
import { publishedOnly } from './access/publishedOnly'
import { deletePostDependents } from './hooks/deletePostDependents'
import { maintainMediaRefs } from './hooks/mediaRefs'
import { publishChecklist } from './hooks/publishChecklist'
import { redirectOnSlugChange, setFirstPublishedAt } from './hooks/redirectOnSlugChange'
import { revalidateHooks } from './hooks/revalidate'

const revalidation = revalidateHooks('posts')

export const TITLE_MAX = 200
export const RELATED_POSTS_MAX = 4
export const SLUG_IN_USE_MESSAGE = 'Slug is already in use'

/** `beforeValidate` on `slug`: fills the slug from the title when empty (Requirement 2.3). */
const generateSlug: FieldHook = ({ value, siblingData }) => {
  if (typeof value === 'string' && value.trim() !== '') return value
  const title = (siblingData as { title?: unknown } | undefined)?.title
  return typeof title === 'string' && title.trim() !== '' ? slugify(title) : value
}

/** Pattern, length and friendly uniqueness pre-check. The unique DB index remains the guarantee. */
const validatePostSlug = async (
  value: string | null | undefined,
  { id, req }: { id?: number | string; req: import('payload').PayloadRequest },
): Promise<true | string> => {
  if (typeof value !== 'string' || value === '') return 'Slug is required'
  if (!validateSlug(value)) {
    return `Slug must use lowercase letters, digits and single hyphens, at most ${SLUG_MAX_LENGTH} characters`
  }
  const existing = await req.payload.find({
    collection: 'posts',
    where: id === undefined ? { slug: { equals: value } } : { and: [{ slug: { equals: value } }, { id: { not_equals: id } }] },
    limit: 1,
    depth: 0,
    draft: false,
    overrideAccess: true,
    req,
  })
  return existing.totalDocs > 0 ? SLUG_IN_USE_MESSAGE : true
}

/**
 * `beforeValidate`: tag entries that are names rather than ids are resolved to existing tags
 * (case-insensitive) or created in the same transaction with a generated slug (Requirement 1.8).
 * Entries that are numbers or digit-only strings are treated as ids.
 */
const resolveTagNames: CollectionBeforeValidateHook = async ({ data, req }) => {
  if (!data || !Array.isArray(data.tags)) return data
  const isName = (entry: unknown): entry is string => typeof entry === 'string' && !/^\d+$/.test(entry)
  const entries: unknown[] = data.tags
  if (!entries.some(isName)) return data

  const found = await req.payload.find({
    collection: 'tags',
    limit: 0,
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  const existing = (found.docs as unknown as Array<{ id: number | string; name: string; slug: string }>).map((t) => ({
    id: t.id,
    name: t.name,
    slug: t.slug,
  }))
  const resolved = resolveTags(entries.filter(isName), existing)
  const idByName = new Map<string, number | string>()
  for (const tag of resolved) {
    let id = tag.id
    if (tag.isNew) {
      const created = await req.payload.create({
        collection: 'tags',
        data: { name: tag.name, slug: tag.slug, description: '' },
        overrideAccess: true,
        req,
      })
      id = created.id
    }
    if (id !== undefined) idByName.set(tag.name.trim().toLowerCase(), id)
  }

  const seen = new Set<string>()
  const tags: Array<number | string> = []
  for (const entry of entries) {
    const id = isName(entry) ? idByName.get(entry.trim().toLowerCase()) : (entry as number | string | undefined)
    if (id === undefined || id === null) continue
    const key = String(id)
    if (seen.has(key)) continue
    seen.add(key)
    tags.push(id)
  }
  return { ...data, tags }
}

/** `beforeChange`: recomputes `contentText` and `readingTime` from `content` (Requirements 2.7, 2.8). */
const computeContentFields: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  if (!data) return data
  const content = 'content' in data ? data.content : originalDoc?.content
  if (!('content' in data) && originalDoc?.contentText !== undefined) return data
  const contentText = lexicalToText(content)
  return { ...data, contentText, readingTime: readingTime(contentText) }
}

/** `beforeChange`: sets `publishedAt` when the post is published without one. Editable afterwards. */
const setPublishedAt: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  if (data?._status === 'published' && !data.publishedAt && !originalDoc?.publishedAt) {
    return { ...data, publishedAt: new Date().toISOString() }
  }
  return data
}

const validateRelatedPosts = (
  value: unknown,
  { id }: { id?: number | string },
): true | string => {
  if (!Array.isArray(value)) return true
  if (value.length > RELATED_POSTS_MAX) return `At most ${RELATED_POSTS_MAX} related posts`
  const selfId = id === undefined ? undefined : String(id)
  const refersToSelf = value.some((entry) => {
    const ref = typeof entry === 'object' && entry !== null ? (entry as { id?: unknown }).id : entry
    return selfId !== undefined && ref !== undefined && String(ref) === selfId
  })
  return refersToSelf ? 'A post cannot be related to itself' : true
}

/**
 * Posts (task 5.16). Fields per design "posts". No `author`, `views` or `shares` fields.
 *
 * - `content` uses the block-aware `hsbEditor` (blocks/lexical.ts).
 * - Generated `search_tsv` column and its GIN index: `afterSchemaInit` in `payload.config.ts` (5.19).
 */
export const Posts: CollectionConfig = {
  slug: 'posts',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'category', '_status', 'publishedAt'],
    // "Preview" button in the edit view: opens the latest saved draft in a new tab, marked with a
    // PREVIEW tag. The page requires the Editor session (app/(frontend)/live-preview/[id]/page.tsx).
    // Save first: the preview shows what is saved (autosave runs every 2 s).
    preview: (doc) =>
      doc?.id === undefined || doc?.id === null
        ? null
        : `${config.siteUrl}/live-preview/${encodeURIComponent(String(doc.id))}`,
  },
  access: {
    create: isEditor,
    read: publishedOnly,
    update: isEditor,
    delete: isEditor,
    readVersions: isEditor,
  },
  versions: {
    maxPerDoc: 100,
    drafts: {
      autosave: { interval: 2000 },
      schedulePublish: true,
    },
  },
  indexes: [{ fields: ['_status', 'publishedAt'] }],
  hooks: {
    beforeValidate: [resolveTagNames],
    // `publishChecklist` needs the `readingTime` computed by `computeContentFields`.
    beforeChange: [computeContentFields, maintainMediaRefs, publishChecklist, setPublishedAt, setFirstPublishedAt],
    // Revalidation runs after the redirect hook so a slug change has its redirect row first.
    afterChange: [redirectOnSlugChange('/post'), revalidation.afterChange],
    // Comments, likes, counters and notifications of the post go with it (see the hook).
    beforeDelete: [deletePostDependents],
    afterDelete: [revalidation.afterDelete],
  },
  fields: [
    { name: 'title', type: 'text', required: true, maxLength: TITLE_MAX },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      maxLength: SLUG_MAX_LENGTH,
      hooks: { beforeValidate: [generateSlug] },
      validate: validatePostSlug as never,
      admin: { position: 'sidebar' },
    },
    {
      name: 'excerpt',
      type: 'textarea',
      maxLength: EXCERPT_MAX,
      validate: (value: unknown) => {
        const result = validateExcerpt(value)
        return result.valid ? true : result.message
      },
    },
    {
      name: 'content',
      type: 'richText',
      editor: hsbEditor,
    },
    {
      name: 'contentText',
      type: 'textarea',
      admin: { hidden: true },
      access: { read: isEditorField },
    },
    { name: 'coverImage', type: 'upload', relationTo: 'media' },
    { name: 'category', type: 'relationship', relationTo: 'categories', index: true, admin: { position: 'sidebar' } },
    {
      name: 'tags',
      type: 'relationship',
      relationTo: 'tags',
      hasMany: true,
      admin: { allowCreate: true, position: 'sidebar' },
    },
    {
      name: 'publishedAt',
      type: 'date',
      index: true,
      admin: { position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } },
    },
    {
      name: 'firstPublishedAt',
      type: 'date',
      admin: { hidden: true },
      access: { read: isEditorField },
    },
    {
      name: 'readingTime',
      type: 'number',
      admin: { readOnly: true, position: 'sidebar' },
    },
    { name: 'featured', type: 'checkbox', defaultValue: false, admin: { position: 'sidebar' } },
    {
      name: 'demo',
      type: 'checkbox',
      defaultValue: false,
      index: true,
      admin: {
        position: 'sidebar',
        description: 'Demo / sample article. Shows a "Demo post" notice and is hidden on the site unless SHOW_DEMO_POSTS=true.',
      },
    },
    {
      // Admin-only control (no stored data): requests a signed Draft_Preview_Link (4.11).
      name: 'previewLink',
      type: 'ui',
      admin: {
        position: 'sidebar',
        components: { Field: '/components/admin/PreviewLinkButton' },
      },
    },
    {
      name: 'relatedPosts',
      type: 'relationship',
      relationTo: 'posts',
      hasMany: true,
      maxRows: RELATED_POSTS_MAX,
      validate: validateRelatedPosts as never,
    },
    {
      name: 'sources',
      type: 'array',
      maxRows: SOURCES_MAX,
      fields: [
        { name: 'label', type: 'text', required: true, minLength: 1, maxLength: SOURCE_LABEL_MAX },
        {
          name: 'url',
          type: 'text',
          required: true,
          validate: (value: unknown) =>
            typeof value === 'string' && isAbsoluteHttpUrl(value)
              ? true
              : 'URL must be an absolute http or https URL of at most 2048 characters',
        },
        { name: 'note', type: 'textarea', maxLength: SOURCE_NOTE_MAX },
      ],
    },
    {
      name: 'seo',
      type: 'group',
      fields: [
        { name: 'metaTitle', type: 'text' },
        { name: 'metaDescription', type: 'textarea' },
        { name: 'image', type: 'upload', relationTo: 'media' },
      ],
    },
    {
      name: 'mediaRefs',
      type: 'relationship',
      relationTo: 'media',
      hasMany: true,
      admin: { hidden: true },
      access: { read: isEditorField },
    },
  ],
}
