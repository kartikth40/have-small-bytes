import { lexicalToText } from '@/lib/lexicalText'
import { slugify } from '@/lib/slug'

export type TocItem = { id: string; text: string; level: 2 | 3 }

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * Lists the h2/h3 headings of a Lexical document with the same ids RichText generates
 * (same slug function, same `-2`, `-3` suffixes for repeats, same document order).
 * h1 renders as h2 and h4 to h6 render as h4, as in RichText. h4 is not listed.
 */
export function buildToc(data: unknown): TocItem[] {
  const root = isRec(data) && isRec(data.root) ? data.root : null
  if (!root) return []
  const used = new Set<string>()
  const items: TocItem[] = []

  const visit = (node: unknown) => {
    if (!isRec(node)) return
    if (node.type === 'heading') {
      const text = lexicalToText(node).trim()
      const base = slugify(lexicalToText(node))
      if (!base) return
      let id = base
      for (let i = 2; used.has(id); i++) id = `${base}-${i}`
      used.add(id)
      const tag = typeof node.tag === 'string' ? node.tag : 'h2'
      if (tag === 'h1' || tag === 'h2') items.push({ id, text, level: 2 })
      else if (tag === 'h3') items.push({ id, text, level: 3 })
      return
    }
    if (Array.isArray(node.children)) node.children.forEach(visit)
  }
  visit(root)
  return items
}
