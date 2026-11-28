import type { CollectionConfig, Validate } from 'payload'

import { isEditor } from './access/isEditor'
import { revalidateHooks } from './hooks/revalidate'

const revalidation = revalidateHooks('redirects')

const MAX_HOPS = 5

function siteOrigin(): string | null {
  try {
    return new URL(process.env.SITE_URL || 'http://localhost:3000').origin
  } catch {
    return null
  }
}

/** Returns the site path for a `to` value, or null when it is not a path or a same-origin URL. */
function toPath(value: string): string | null {
  if (value.startsWith('/')) return value
  try {
    const url = new URL(value)
    if (url.origin !== siteOrigin()) return null
    return `${url.pathname}${url.search}`
  } catch {
    return null
  }
}

const validateFrom: Validate<string, unknown, { to?: string }> = (value) => {
  if (typeof value !== 'string' || !value.startsWith('/')) return 'The "from" path must start with "/".'
  if (value.startsWith('//')) return 'The "from" path must not start with "//".'
  if (/[?#]/.test(value)) return 'The "from" path must not contain a query string or fragment.'
  return true
}

const validateTo: Validate<string, unknown, { from?: string }> = async (value, { siblingData, req, id }) => {
  if (typeof value !== 'string' || value.length === 0) return 'The "to" value is required.'
  if (value.startsWith('//')) return 'The "to" value must not start with "//".'

  const toTarget = toPath(value)
  if (toTarget === null) return 'The "to" value must start with "/" or be an absolute URL on this site.'

  const from = siblingData?.from
  if (typeof from !== 'string' || from.length === 0) return true
  if (toTarget === from) return 'A redirect must not point to itself.'

  // Follow the chain from `to` through the other rows, up to MAX_HOPS hops.
  const others = await req.payload.find({
    collection: 'redirects',
    limit: 0,
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  const map = new Map<string, string>()
  for (const row of others.docs as unknown as Array<{ id: number | string; from: string; to: string }>) {
    if (id !== undefined && String(row.id) === String(id)) continue
    const target = toPath(row.to)
    if (target !== null) map.set(row.from, target)
  }

  let current = toTarget
  for (let hop = 0; hop < MAX_HOPS; hop += 1) {
    const next = map.get(current)
    if (next === undefined) return true
    if (next === from) return 'This redirect would create a loop.'
    current = next
  }
  return map.has(current) ? `This redirect would create a chain longer than ${MAX_HOPS} hops.` : true
}

export const Redirects: CollectionConfig = {
  slug: 'redirects',
  admin: {
    useAsTitle: 'from',
    defaultColumns: ['from', 'to', 'statusCode'],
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
    {
      name: 'from',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      validate: validateFrom,
    },
    {
      name: 'to',
      type: 'text',
      required: true,
      validate: validateTo,
    },
    {
      name: 'statusCode',
      type: 'number',
      defaultValue: 301,
      admin: { readOnly: true },
      hooks: { beforeChange: [() => 301] },
    },
  ],
}
