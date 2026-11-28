import { APIError } from 'payload'
import type { CollectionAfterChangeHook, CollectionBeforeChangeHook } from 'payload'

import { planRedirectUpdate, RedirectPlanError, type RedirectEntry } from '../../lib/redirects'

type RedirectRow = RedirectEntry & { id: number | string }

/**
 * `beforeChange`: sets `firstPublishedAt` once, when `_status` first becomes `published`.
 * Never overwrites an existing value.
 */
export const setFirstPublishedAt: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  if (data?._status === 'published' && !data.firstPublishedAt && !originalDoc?.firstPublishedAt) {
    return { ...data, firstPublishedAt: new Date().toISOString() }
  }
  if (originalDoc?.firstPublishedAt && !data?.firstPublishedAt) {
    return { ...data, firstPublishedAt: originalDoc.firstPublishedAt }
  }
  return data
}

/**
 * `afterChange` factory: when an already published document changes slug, keeps the
 * `redirects` collection consistent inside the save transaction (`req` is passed to every
 * Local API call). Throws on failure, which rolls the save back (Requirements 2.4, 2.5).
 *
 * @param pathPrefix public path prefix of the collection, e.g. `/post` or `/category`
 */
export const redirectOnSlugChange =
  (pathPrefix: string): CollectionAfterChangeHook =>
  async ({ doc, previousDoc, operation, req }) => {
    if (operation !== 'update' || !previousDoc) return doc
    if (doc?._status !== undefined && doc._status !== 'published') return doc
    if (!previousDoc.firstPublishedAt) return doc
    if (!previousDoc.slug || !doc.slug || previousDoc.slug === doc.slug) return doc

    const oldPath = `${pathPrefix}/${previousDoc.slug}`
    const newPath = `${pathPrefix}/${doc.slug}`

    const found = await req.payload.find({
      collection: 'redirects',
      limit: 0,
      pagination: false,
      depth: 0,
      overrideAccess: true,
      req,
    })
    const rows = found.docs as unknown as RedirectRow[]

    let plan
    try {
      plan = planRedirectUpdate(
        rows.map((r) => ({ from: r.from, to: r.to })),
        oldPath,
        newPath,
      )
    } catch (error) {
      if (error instanceof RedirectPlanError) {
        throw new APIError(`Redirect required: ${error.message}`, 400, undefined, true)
      }
      throw error
    }

    const idByFrom = new Map(rows.map((r) => [r.from, r.id]))

    for (const from of plan.deletes) {
      const id = idByFrom.get(from)
      if (id === undefined) continue
      await req.payload.delete({ collection: 'redirects', id, overrideAccess: true, req })
    }

    for (const entry of plan.upserts) {
      const id = idByFrom.get(entry.from)
      if (id !== undefined) {
        await req.payload.update({
          collection: 'redirects',
          id,
          data: { to: entry.to },
          overrideAccess: true,
          req,
        })
      } else {
        await req.payload.create({
          collection: 'redirects',
          data: { from: entry.from, to: entry.to, statusCode: 301 },
          overrideAccess: true,
          req,
        })
      }
    }

    return doc
  }
