import type { Block } from 'payload'

/** Languages the server highlighter supports (design section 4), plus `text` for plain output. */
export const CODE_LANGUAGES = [
  'js',
  'jsx',
  'ts',
  'tsx',
  'json',
  'yaml',
  'bash',
  'shell',
  'sql',
  'java',
  'kotlin',
  'python',
  'go',
  'rust',
  'c',
  'cpp',
  'csharp',
  'html',
  'css',
  'xml',
  'markdown',
  'diff',
  'text',
] as const

/** Number of lines in a code string. One trailing newline does not add a line. Empty code has 0 lines. */
export function countCodeLines(code: unknown): number {
  if (typeof code !== 'string' || code === '') return 0
  const normalised = code.replace(/\r\n?/g, '\n').replace(/\n$/, '')
  return normalised.split('\n').length
}

/**
 * Validates highlight rows: each `line` must be a positive integer no greater than the number of code lines.
 * Returns `true` or an error message.
 */
export function validateHighlightLines(value: unknown, code: unknown): true | string {
  if (value === undefined || value === null) return true
  if (!Array.isArray(value)) return 'Highlight lines must be a list.'
  const total = countCodeLines(code)
  for (const row of value) {
    const line = (row as { line?: unknown } | null)?.line
    if (typeof line !== 'number' || !Number.isInteger(line) || line < 1) {
      return 'Each highlighted line must be a positive whole number.'
    }
    if (line > total) {
      return `Highlighted line ${line} is beyond the end of the code (${total} ${total === 1 ? 'line' : 'lines'}).`
    }
  }
  return true
}

export const Code: Block = {
  slug: 'code',
  labels: { singular: 'Code', plural: 'Code blocks' },
  fields: [
    {
      name: 'language',
      type: 'select',
      required: true,
      defaultValue: 'text',
      options: CODE_LANGUAGES.map((value) => ({ label: value, value })),
    },
    { name: 'filename', type: 'text', maxLength: 255 },
    { name: 'code', type: 'textarea', required: true },
    {
      name: 'highlightLines',
      type: 'array',
      fields: [{ name: 'line', type: 'number', required: true, min: 1 }],
      validate: (value: unknown, { siblingData }: { siblingData?: unknown }) =>
        validateHighlightLines(value, (siblingData as { code?: unknown } | undefined)?.code),
    },
  ],
}
