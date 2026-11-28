import { highlight } from '@/lib/highlight'

import { CodeCopyButton } from '../article/CodeCopyButton'

export type CodeBlockProps = {
  code: string
  language: string
  filename?: string | null
  highlightLines?: readonly number[]
}

/**
 * Server component. Renders highlighted code with the old code-block frame: a top bar with the
 * language (drawn by CSS from `data-language`, so the block text is unchanged) and a copy button.
 * The injected HTML comes only from `lib/highlight.ts`, which escapes all code text.
 * This is the one file exempt from `react/no-danger` (see eslint.config.mjs).
 */
export async function CodeBlock({ code, language, filename, highlightLines = [] }: CodeBlockProps) {
  const { html } = await highlight(code, language, highlightLines)
  return (
    <div className="rt-code" data-language={language} data-filename={filename || undefined}>
      <div className="rt-code__bar">
        <div className="rt-code__type" data-language={language} data-filename={filename || undefined} />
        <CodeCopyButton code={code} />
      </div>
      <div dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  )
}
