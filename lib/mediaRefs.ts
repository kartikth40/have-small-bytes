/**
 * Pure helpers that collect the media ids an Article refers to: `coverImage`, `seo.image`,
 * and every Lexical `upload` node and `figure` block in `content` (design section 5, step 4).
 */

export type MediaId = number | string

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Accepts an id or a populated document `{ id }`. Returns undefined for anything else. */
export function toMediaId(value: unknown): MediaId | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value !== '') return value
  if (isRecord(value)) return toMediaId(value.id)
  return undefined
}

function walk(node: unknown, out: MediaId[], depth: number): void {
  if (depth > 200) return
  if (Array.isArray(node)) {
    for (const item of node) walk(item, out, depth + 1)
    return
  }
  if (!isRecord(node)) return

  if (node.type === 'upload' && (node.relationTo === undefined || node.relationTo === 'media')) {
    const id = toMediaId(node.value)
    if (id !== undefined) out.push(id)
  }

  const fields = node.fields
  if (isRecord(fields) && fields.blockType === 'figure') {
    const id = toMediaId(fields.media)
    if (id !== undefined) out.push(id)
  }

  // Descend everywhere: `root`, `children`, and block `fields` (e.g. a callout body).
  for (const key of Object.keys(node)) {
    if (key === 'value' || key === 'type' || key === 'text') continue
    const child = node[key]
    if (typeof child === 'object' && child !== null) walk(child, out, depth + 1)
  }
}

/** Media ids used by upload nodes and figure blocks in Lexical JSON, in document order, with duplicates removed. */
export function collectContentMediaIds(content: unknown): MediaId[] {
  const out: MediaId[] = []
  walk(content, out, 0)
  return dedupe(out)
}

/** Media ids from `coverImage`, `seo.image` and `content`, de-duplicated by string form. */
export function collectMediaIds(doc: { coverImage?: unknown; seo?: unknown; content?: unknown }): MediaId[] {
  const out: MediaId[] = []
  const cover = toMediaId(doc.coverImage)
  if (cover !== undefined) out.push(cover)
  const seoImage = isRecord(doc.seo) ? toMediaId(doc.seo.image) : undefined
  if (seoImage !== undefined) out.push(seoImage)
  out.push(...collectContentMediaIds(doc.content))
  return dedupe(out)
}

function dedupe(ids: MediaId[]): MediaId[] {
  const seen = new Set<string>()
  const result: MediaId[] = []
  for (const id of ids) {
    const key = String(id)
    if (seen.has(key)) continue
    seen.add(key)
    result.push(id)
  }
  return result
}
