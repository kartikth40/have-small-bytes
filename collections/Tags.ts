import type { CollectionConfig, FieldHook, Validate } from 'payload'

import { slugify, SLUG_MAX_LENGTH, validateSlug } from '../lib/slug'
import { isEditor } from './access/isEditor'
import { revalidateHooks } from './hooks/revalidate'

const revalidation = revalidateHooks('tags')

const fillSlugFromName: FieldHook = ({ value, data }) => {
  if (typeof value === 'string' && value.trim().length > 0) return value.trim()
  const name = data?.name
  return typeof name === 'string' ? slugify(name) : value
}

const validateTagSlug: Validate<string, unknown, { name?: string }> = async (value, { id, req }) => {
  if (typeof value !== 'string' || value.length === 0) return 'Slug is required.'
  if (!validateSlug(value)) {
    return `Slug may contain only lowercase letters, digits and single hyphens, up to ${SLUG_MAX_LENGTH} characters.`
  }
  const existing = await req.payload.find({
    collection: 'tags',
    where: id === undefined ? { slug: { equals: value } } : { and: [{ slug: { equals: value } }, { id: { not_equals: id } }] },
    limit: 1,
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return existing.docs.length > 0 ? 'This slug is already in use.' : true
}

export const Tags: CollectionConfig = {
  slug: 'tags',
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'slug'],
  },
  access: {
    read: () => true,
    create: isEditor,
    update: isEditor,
    delete: isEditor,
  },
  hooks: {
    afterChange: [revalidation.afterChange],
    afterDelete: [revalidation.afterDelete],
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      maxLength: SLUG_MAX_LENGTH,
      hooks: { beforeValidate: [fillSlugFromName] },
      validate: validateTagSlug,
    },
    { name: 'description', type: 'textarea' },
  ],
}
