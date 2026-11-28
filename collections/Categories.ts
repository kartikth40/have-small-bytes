import type { CollectionConfig, FieldHook, Validate } from 'payload'

import { CATEGORY_COLORS, DEFAULT_CATEGORY_COLOR } from '../lib/categoryColors'
import { CATEGORY_ICONS, DEFAULT_CATEGORY_ICON } from '../lib/categoryIcons'
import { parentErrorMessage, validateParent, type CategoryNode } from '../lib/categoryDepth'
import { slugify, SLUG_MAX_LENGTH, validateSlug } from '../lib/slug'
import { isEditor } from './access/isEditor'
import { revalidateHooks } from './hooks/revalidate'

const revalidation = revalidateHooks('categories')

type CategoryRow = { id: number | string; parent?: number | string | { id: number | string } | null }

const refId = (value: unknown): string | null => {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'object') {
    const id = (value as { id?: number | string }).id
    return id === undefined ? null : String(id)
  }
  return String(value)
}

const fillSlugFromName: FieldHook = ({ value, data }) => {
  if (typeof value === 'string' && value.trim().length > 0) return value.trim()
  const name = data?.name
  return typeof name === 'string' ? slugify(name) : value
}

const validateCategorySlug: Validate<string, unknown, { name?: string }> = async (value, { id, req }) => {
  if (typeof value !== 'string' || value.length === 0) return 'Slug is required.'
  if (!validateSlug(value)) {
    return `Slug may contain only lowercase letters, digits and single hyphens, up to ${SLUG_MAX_LENGTH} characters.`
  }
  const existing = await req.payload.find({
    collection: 'categories',
    where: id === undefined ? { slug: { equals: value } } : { and: [{ slug: { equals: value } }, { id: { not_equals: id } }] },
    limit: 1,
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return existing.docs.length > 0 ? 'This slug is already in use.' : true
}

const validateCategoryParent: Validate<unknown, unknown, unknown> = async (value, { id, req }) => {
  const parentId = refId(value)
  if (parentId === null) return true

  const all = await req.payload.find({
    collection: 'categories',
    limit: 0,
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  const forest: CategoryNode[] = (all.docs as unknown as CategoryRow[]).map((c) => ({
    id: String(c.id),
    parent: refId(c.parent),
  }))

  // On create there is no stored category yet, so it cannot be anyone's parent or child.
  const result = validateParent(forest, id === undefined ? '' : String(id), parentId)
  return result.ok ? true : parentErrorMessage(result.reason)
}

export const Categories: CollectionConfig = {
  slug: 'categories',
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'slug', 'parent', 'order'],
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
      validate: validateCategorySlug,
    },
    { name: 'shortName', type: 'text' },
    { name: 'description', type: 'textarea' },
    {
      name: 'parent',
      type: 'relationship',
      relationTo: 'categories',
      index: true,
      validate: validateCategoryParent,
    },
    { name: 'order', type: 'number', defaultValue: 0 },
    {
      name: 'color',
      type: 'select',
      options: CATEGORY_COLORS.map((value) => ({ label: value.charAt(0).toUpperCase() + value.slice(1), value })),
      defaultValue: DEFAULT_CATEGORY_COLOR,
      admin: { description: 'Badge colour on the site' },
    },
    {
      name: 'icon',
      type: 'select',
      options: CATEGORY_ICONS.map((value) => ({ label: value.charAt(0).toUpperCase() + value.slice(1), value })),
      defaultValue: DEFAULT_CATEGORY_ICON,
      admin: { description: 'Icon shown next to the category name' },
    },
  ],
}
