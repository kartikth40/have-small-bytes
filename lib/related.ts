/**
 * Related articles selection (Requirement 6.17). Pure, no Payload imports.
 *
 * 1. Manual picks (published, excluding self) win: the first `limit` of them.
 * 2. Otherwise candidates sharing at least one tag, by shared tag count desc, publishedAt desc, id desc.
 * 3. Remaining slots: candidates in the same category, by publishedAt desc, id desc.
 * 4. Self is excluded, duplicates removed, result capped at `limit`.
 */

export type RelatedSelf = {
  id: string
  tagIds: readonly string[]
  categoryId: string | null
}

export type RelatedCard = {
  id: string
  publishedAt: string | null
}

export type CandidateCard = RelatedCard & {
  tagIds: readonly string[]
  categoryId: string | null
}

export const RELATED_LIMIT = 4

const time = (iso: string | null): number => {
  if (iso === null) return Number.NEGATIVE_INFINITY
  const t = Date.parse(iso)
  return Number.isNaN(t) ? Number.NEGATIVE_INFINITY : t
}

const newestFirst = (a: RelatedCard, b: RelatedCard): number => {
  const diff = time(b.publishedAt) - time(a.publishedAt)
  if (diff !== 0 && !Number.isNaN(diff)) return diff
  return a.id === b.id ? 0 : a.id < b.id ? 1 : -1
}

export function selectRelated(
  self: RelatedSelf,
  manual: readonly RelatedCard[],
  candidates: readonly CandidateCard[],
  limit: number = RELATED_LIMIT,
): string[] {
  const cap = Math.max(0, Math.floor(limit))
  const chosen: string[] = []
  const taken = new Set<string>([self.id])

  const take = (id: string): void => {
    if (chosen.length >= cap || taken.has(id)) return
    taken.add(id)
    chosen.push(id)
  }

  for (const card of manual) take(card.id)
  if (chosen.length > 0) return chosen

  const selfTags = new Set(self.tagIds)
  const unique = new Map<string, CandidateCard>()
  for (const c of candidates) if (!unique.has(c.id)) unique.set(c.id, c)

  const withShared = [...unique.values()]
    .map((c) => ({ card: c, shared: new Set(c.tagIds.filter((t) => selfTags.has(t))).size }))
    .filter((x) => x.shared > 0)
    .sort((a, b) => b.shared - a.shared || newestFirst(a.card, b.card))
  for (const x of withShared) take(x.card.id)

  if (self.categoryId !== null) {
    const sameCategory = [...unique.values()]
      .filter((c) => c.categoryId === self.categoryId)
      .sort(newestFirst)
    for (const c of sameCategory) take(c.id)
  }

  return chosen
}
