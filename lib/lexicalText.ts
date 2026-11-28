type LexicalNode = {
  type?: string
  text?: unknown
  children?: unknown
  fields?: Record<string, unknown>
  [key: string]: unknown
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function collectChildren(children: unknown, out: string[]): void {
  if (!Array.isArray(children)) return
  for (const child of children) collectNode(child, out)
}

function pushText(value: unknown, out: string[]): void {
  if (typeof value === 'string' && value.length > 0) out.push(value)
}

function collectBlock(fields: Record<string, unknown>, out: string[]): void {
  switch (fields.blockType) {
    case 'callout':
      collectNode(fields.body, out)
      break
    case 'keyTakeaways':
      if (Array.isArray(fields.items)) {
        for (const item of fields.items) {
          if (isRecord(item)) pushText(item.text, out)
        }
      }
      break
    case 'figure':
      pushText(fields.caption, out)
      break
    case 'code':
      pushText(fields.code, out)
      break
    default:
      break
  }
}

function collectNode(node: unknown, out: string[]): void {
  if (!isRecord(node)) return
  const n = node as LexicalNode

  if (n.type === 'block' || n.type === 'inlineBlock') {
    if (isRecord(n.fields)) collectBlock(n.fields, out)
    return
  }

  if (n.type === 'upload') {
    if (isRecord(n.fields)) pushText(n.fields.caption, out)
    return
  }

  if (n.type === 'text') {
    pushText(n.text, out)
    return
  }

  if (isRecord(n.root)) {
    collectNode(n.root, out)
    return
  }

  collectChildren(n.children, out)
}

/**
 * Walks Lexical JSON in document order and joins text nodes and block text
 * (callout body, key takeaways, figure caption, code text) with single spaces.
 * Accepts either the editor state (`{ root }`) or a root/node directly.
 */
export function lexicalToText(root: unknown): string {
  const out: string[] = []
  collectNode(root, out)
  return out.join(' ').replace(/\s+/g, ' ').trim()
}
