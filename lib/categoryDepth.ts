/**
 * Category depth validation (Requirement 1.2). Pure functions, no Payload imports.
 * The hierarchy may be at most two levels deep: a primary category and its children.
 */

export interface CategoryNode {
  id: string
  parent: string | null
}

export type ParentValidation =
  | { ok: true }
  | { ok: false; reason: 'self' | 'parent-has-parent' | 'has-children' | 'parent-not-found' }

export const MAX_CATEGORY_DEPTH = 2

/**
 * Accepts the assignment if and only if the parent is not the category itself,
 * the parent has no parent of its own, and the category has no children.
 * A null/undefined parent (making the category primary) is always accepted.
 * A parent id absent from the forest is rejected.
 */
export function validateParent(
  forest: readonly CategoryNode[],
  categoryId: string,
  parentId: string | null | undefined,
): ParentValidation {
  if (parentId === null || parentId === undefined || parentId === '') return { ok: true }
  if (parentId === categoryId) return { ok: false, reason: 'self' }

  const parent = forest.find((c) => c.id === parentId)
  if (!parent) return { ok: false, reason: 'parent-not-found' }
  if (parent.parent !== null && parent.parent !== undefined) {
    return { ok: false, reason: 'parent-has-parent' }
  }
  if (forest.some((c) => c.parent === categoryId)) return { ok: false, reason: 'has-children' }
  return { ok: true }
}

/** Returns the forest with the category's parent set to parentId. Does not validate. */
export function applyParent(
  forest: readonly CategoryNode[],
  categoryId: string,
  parentId: string | null,
): CategoryNode[] {
  return forest.map((c) => (c.id === categoryId ? { ...c, parent: parentId } : c))
}

/** Maximum depth of the forest: 0 when empty, 1 for roots only, 2 with children. */
export function maxDepth(forest: readonly CategoryNode[]): number {
  const byId = new Map(forest.map((c) => [c.id, c]))
  let max = 0
  for (const node of forest) {
    let depth = 1
    let current = node
    const seen = new Set<string>([node.id])
    while (current.parent !== null && current.parent !== undefined) {
      const next = byId.get(current.parent)
      if (!next || seen.has(next.id)) break
      seen.add(next.id)
      depth += 1
      current = next
    }
    if (depth > max) max = depth
  }
  return max
}

/** Human-readable message for a failed validation, for the `parent` field error. */
export function parentErrorMessage(
  reason: Exclude<ParentValidation, { ok: true }>['reason'],
): string {
  switch (reason) {
    case 'self':
      return 'A category cannot be its own parent.'
    case 'parent-has-parent':
      return 'The chosen parent already has a parent. Categories can be nested only two levels deep.'
    case 'has-children':
      return 'This category has sub-categories, so it cannot be given a parent. Categories can be nested only two levels deep.'
    case 'parent-not-found':
      return 'The chosen parent category does not exist.'
  }
}
