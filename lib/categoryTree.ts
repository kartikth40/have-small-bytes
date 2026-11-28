/**
 * Pure category tree helpers (Requirements 1.5, 6.6, 6.9). No Payload imports.
 * The hierarchy is at most two levels deep, but the helpers do not rely on it and
 * guard against cycles so that bad data cannot cause an infinite loop.
 */

export type TreeCategory = {
  id: string
  parentId: string | null
}

export type OrderedCategory = TreeCategory & {
  name: string
  order: number
}

/** The category itself followed by every descendant, in breadth-first order. Unknown id gives `[]`. */
export function descendantIds(categories: readonly TreeCategory[], id: string): string[] {
  if (!categories.some((c) => c.id === id)) return []
  const childrenOf = new Map<string, string[]>()
  for (const c of categories) {
    if (c.parentId === null) continue
    const list = childrenOf.get(c.parentId)
    if (list) list.push(c.id)
    else childrenOf.set(c.parentId, [c.id])
  }
  const result: string[] = [id]
  const seen = new Set<string>([id])
  for (let i = 0; i < result.length; i += 1) {
    for (const child of childrenOf.get(result[i] as string) ?? []) {
      if (seen.has(child)) continue
      seen.add(child)
      result.push(child)
    }
  }
  return result
}

/** Categories from the root down to `id` (inclusive). Unknown id gives `[]`. */
export function breadcrumbs<T extends TreeCategory>(categories: readonly T[], id: string): T[] {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const chain: T[] = []
  const seen = new Set<string>()
  let current = byId.get(id)
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    chain.unshift(current)
    current = current.parentId === null ? undefined : byId.get(current.parentId)
  }
  return chain
}

/** Sorts by `order` ascending, then name, then id. Returns a new array. */
export function sortCategories<T extends OrderedCategory>(categories: readonly T[]): T[] {
  return [...categories].sort(
    (a, b) => a.order - b.order || a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
  )
}

/** Primary categories (no parent, or a parent that does not exist), sorted. */
export function topLevel<T extends OrderedCategory>(categories: readonly T[]): T[] {
  const ids = new Set(categories.map((c) => c.id))
  return sortCategories(categories.filter((c) => c.parentId === null || !ids.has(c.parentId)))
}

/** Sorted direct children of `id`. */
export function childrenOf<T extends OrderedCategory>(categories: readonly T[], id: string): T[] {
  return sortCategories(categories.filter((c) => c.parentId === id))
}

/**
 * Adds each category's direct count to the counts of its ancestors.
 * `direct` maps category id to a count of its own items. Returns a count per known category id.
 */
export function rollUpCounts(
  categories: readonly TreeCategory[],
  direct: ReadonlyMap<string, number>,
): Map<string, number> {
  const totals = new Map<string, number>()
  for (const c of categories) totals.set(c.id, 0)
  for (const c of categories) {
    const own = direct.get(c.id) ?? 0
    if (own === 0) continue
    for (const node of breadcrumbs(categories, c.id)) {
      totals.set(node.id, (totals.get(node.id) ?? 0) + own)
    }
  }
  return totals
}
