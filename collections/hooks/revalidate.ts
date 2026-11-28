import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  GlobalAfterChangeHook,
  PayloadRequest,
} from 'payload'

import {
  involvesPublishedState,
  revalidateAll,
  type ResolvedRefs,
  type RevalidateDoc,
  type RevalidateKind,
} from '../../lib/cal/revalidate'

/**
 * Revalidation hooks (Requirements 1.6, 4.16, 4.17).
 *
 * - Set `context.skipRevalidate = true` to bypass (seed script, tests).
 * - Drafts that were never published are skipped; so are autosaves.
 * - Errors are caught and logged: a revalidation failure never fails a save.
 * - Runs inside the save transaction, so lookups pass `req` to see uncommitted rows.
 */

const MAX_CATEGORY_LEVELS = 3

const idOf = (v: unknown): string | number | null => {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'object') {
    const id = (v as { id?: string | number }).id
    return id === undefined ? null : id
  }
  return v as string | number
}

/** Slugs of a category and its ancestors, nearest first. */
async function categoryChain(req: PayloadRequest, ref: unknown): Promise<string[]> {
  const slugs: string[] = []
  let current = idOf(ref)
  for (let i = 0; i < MAX_CATEGORY_LEVELS && current !== null; i += 1) {
    const found = (await req.payload.findByID({
      collection: 'categories',
      id: current,
      depth: 0,
      overrideAccess: true,
      req,
    })) as unknown as { slug?: string; parent?: unknown }
    if (found.slug) slugs.push(found.slug)
    current = idOf(found.parent)
  }
  return slugs
}

async function resolveRefs(
  kind: RevalidateKind,
  req: PayloadRequest,
  doc: RevalidateDoc,
  previousDoc: RevalidateDoc,
): Promise<ResolvedRefs> {
  const resolved: ResolvedRefs = {}

  if (kind === 'posts') {
    const categories: Record<string, string[]> = {}
    for (const d of [doc, previousDoc]) {
      const id = idOf(d?.category)
      if (id !== null && categories[String(id)] === undefined) {
        categories[String(id)] = await categoryChain(req, id)
      }
    }
    resolved.categories = categories

    const tagIds = new Set<string | number>()
    for (const d of [doc, previousDoc]) {
      for (const t of (d?.tags as unknown[] | undefined) ?? []) {
        const id = idOf(t)
        if (id !== null) tagIds.add(id)
      }
    }
    const tags: Record<string, string> = {}
    if (tagIds.size > 0) {
      const found = await req.payload.find({
        collection: 'tags',
        where: { id: { in: Array.from(tagIds) } },
        limit: tagIds.size,
        pagination: false,
        depth: 0,
        overrideAccess: true,
        req,
      })
      for (const t of found.docs as unknown as Array<{ id: string | number; slug: string }>) {
        tags[String(t.id)] = t.slug
      }
    }
    resolved.tags = tags
  }

  if (kind === 'categories') {
    const id = idOf(doc?.id ?? previousDoc?.id)
    if (id !== null) {
      const chain = new Set<string>()
      for (const d of [doc, previousDoc]) {
        if (typeof d?.slug === 'string') chain.add(d.slug)
        for (const slug of await categoryChain(req, d?.parent)) chain.add(slug)
      }
      resolved.categories = { [String(id)]: Array.from(chain) }
    }
  }

  return resolved
}

function isAutosave(req: PayloadRequest): boolean {
  const query = req.query as Record<string, unknown> | undefined
  return query?.autosave === 'true' || query?.autosave === true
}

async function run(
  kind: RevalidateKind,
  req: PayloadRequest,
  context: Record<string, unknown> | undefined,
  doc: RevalidateDoc,
  previousDoc: RevalidateDoc,
  isDelete: boolean,
): Promise<void> {
  if (context?.skipRevalidate) return
  try {
    if (kind === 'posts') {
      if (!isDelete && isAutosave(req)) return
      if (isDelete) {
        const everPublished = doc?._status === 'published' || Boolean(doc?.firstPublishedAt)
        if (!everPublished) return
      } else if (!involvesPublishedState(doc, previousDoc)) {
        return
      }
    }
    const resolved = await resolveRefs(kind, req, doc, previousDoc)
    revalidateAll(kind, doc, previousDoc, resolved)
  } catch (error) {
    req.payload.logger.error({ err: error, msg: `Revalidation failed for ${kind}` })
  }
}

/** Collection hooks: `hooks: { afterChange: [...], afterDelete: [...] }`. */
export function revalidateHooks(kind: Exclude<RevalidateKind, 'site-settings' | 'home-curation'>): {
  afterChange: CollectionAfterChangeHook
  afterDelete: CollectionAfterDeleteHook
} {
  return {
    afterChange: async ({ doc, previousDoc, req, context }) => {
      await run(kind, req, context, doc as RevalidateDoc, previousDoc as RevalidateDoc, false)
      return doc
    },
    afterDelete: async ({ doc, req, context }) => {
      await run(kind, req, context, doc as RevalidateDoc, undefined, true)
      return doc
    },
  }
}

/** Global hook. Globals have no delete. */
export function revalidateGlobalHook(kind: 'site-settings' | 'home-curation'): GlobalAfterChangeHook {
  return async ({ doc, previousDoc, req, context }) => {
    await run(kind, req, context, doc as RevalidateDoc, previousDoc as RevalidateDoc, false)
    return doc
  }
}
