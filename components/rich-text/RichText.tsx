import type { ComponentProps, ReactNode } from 'react'
import {
  RichText as PayloadRichText,
  type JSXConverterArgs,
  type JSXConvertersFunction,
} from '@payloadcms/richtext-lexical/react'

import { lexicalToText } from '@/lib/lexicalText'
import { mediaSrc } from '@/lib/mediaUrl'
import { safeHref } from '@/lib/safeHref'
import { slugify } from '@/lib/slug'

import '@/styles/rich-text.scss'

import { CmsFigure } from '../CmsFigure'
import type { CmsImageData } from '../CmsImage'
import { CodeBlock } from './CodeBlock'
import { logRenderError } from './logRenderError'
import { YouTubeFacade } from './YouTubeFacade'

export type RichTextProps = {
  /** Lexical editor state as stored (`{ root }`), with upload relations populated (depth >= 1). */
  data: unknown
  /** Used only to identify the article in render error entries. */
  articleId: string | number
  className?: string
}

type Rec = Record<string, unknown>
type Args = JSXConverterArgs<Rec & { type?: string }>
type Converters = ReturnType<JSXConvertersFunction>

const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

const HEADING_TAGS = { h1: 'h2', h2: 'h2', h3: 'h3', h4: 'h4', h5: 'h4', h6: 'h4' } as const
const CALLOUT_LABELS: Record<string, string> = {
  note: 'Note',
  tip: 'Tip',
  warning: 'Warning',
  definition: 'Definition',
}
const FIGURE_SIZES = new Set(['inline', 'wide', 'full'])

/** Maps a populated Media document to the narrow shape `CmsImage` renders. */
function toImageData(media: unknown): CmsImageData | null {
  if (!isRec(media)) return null
  // Public `/media/<file>`, never Payload's `/api/media/file/...` (behind the admin gate).
  const src = mediaSrc(media)
  if (!src) return null
  return {
    src,
    width: typeof media.width === 'number' ? media.width : null,
    height: typeof media.height === 'number' ? media.height : null,
    alt: str(media.alt),
    decorative: media.decorative === true,
  }
}

function toLines(rows: unknown): number[] {
  if (!Array.isArray(rows)) return []
  const out: number[] = []
  for (const row of rows) {
    const n = isRec(row) ? row.line : row
    if (typeof n === 'number' && Number.isInteger(n) && n > 0) out.push(n)
  }
  return out
}

function createConverters(articleId: string | number): JSXConvertersFunction {
  const usedIds = new Set<string>()

  const headingId = (text: string): string | undefined => {
    const base = slugify(text)
    if (!base) return undefined
    let id = base
    for (let i = 2; usedIds.has(id); i++) id = `${base}-${i}`
    usedIds.add(id)
    return id
  }

  const renderLink = ({ node, nodesToJSX }: Args): ReactNode => {
    const fields = isRec(node.fields) ? node.fields : {}
    const href = fields.linkType === 'internal' ? '#' : safeHref(str(fields.url))
    const newTab = fields.newTab === true
    const external = /^https?:/i.test(href)
    return (
      <a
        href={href}
        target={newTab ? '_blank' : undefined}
        rel={newTab || external ? 'noopener noreferrer' : undefined}
      >
        {nodesToJSX({ nodes: (node.children as never) ?? [] })}
      </a>
    )
  }

  return ({ defaultConverters }) =>
    ({
      ...defaultConverters,

      heading: ({ node, nodesToJSX }: Args): ReactNode => {
        const tag = HEADING_TAGS[str(node.tag) as keyof typeof HEADING_TAGS] ?? 'h2'
        const Tag = tag
        const id = headingId(lexicalToText(node))
        return (
          <Tag id={id}>
            {nodesToJSX({ nodes: (node.children as never) ?? [] })}
            {/* Empty link: the icon is drawn by CSS, so the heading text is unchanged. */}
            {id ? <a className="rt-anchor" href={`#${id}`} aria-label="Link to this section" /> : null}
          </Tag>
        )
      },

      link: renderLink,
      autolink: renderLink,

      upload: ({ node }: Args): ReactNode => {
        const image = isRec(node.value) && str(node.value.mimeType).startsWith('image/') ? toImageData(node.value) : null
        if (!image) {
          logRenderError({ articleId, blockType: 'upload' })
          return null
        }
        const caption = isRec(node.fields) ? str(node.fields.caption) : ''
        return <CmsFigure className="rt-figure rt-figure--inline" image={{ ...image, caption: caption || null }} />
      },

      blocks: {
        figure: ({ node }: Args): ReactNode => {
          const fields = isRec(node.fields) ? node.fields : {}
          const image = toImageData(fields.media)
          if (!image) {
            logRenderError({ articleId, blockType: 'figure' })
            return null
          }
          const size = FIGURE_SIZES.has(str(fields.size)) ? str(fields.size) : 'inline'
          const caption = str(fields.caption)
          return <CmsFigure className={`rt-figure rt-figure--${size}`} image={{ ...image, caption: caption || null }} />
        },

        callout: ({ node, nodesToJSX }: Args): ReactNode => {
          const fields = isRec(node.fields) ? node.fields : {}
          const variant = str(fields.variant)
          const label = CALLOUT_LABELS[variant]
          if (!label) {
            logRenderError({ articleId, blockType: 'callout' })
            return null
          }
          const root = isRec(fields.body) && isRec(fields.body.root) ? fields.body.root : null
          const children = root && Array.isArray(root.children) ? root.children : []
          // The label is shown with CSS (`data-label`) so the rendered text equals the stored text (3.13).
          return (
            <aside className={`rt-callout rt-callout--${variant}`} data-variant={variant} data-label={label} aria-label={label}>
              {nodesToJSX({ nodes: children as never, parent: root as never })}
            </aside>
          )
        },

        keyTakeaways: ({ node }: Args): ReactNode => {
          const fields = isRec(node.fields) ? node.fields : {}
          const items = Array.isArray(fields.items) ? fields.items : []
          return (
            <section className="rt-takeaways" data-label="Key takeaways" aria-label="Key takeaways">
              <ul>
                {items.map((item, i) => (isRec(item) && str(item.text) ? <li key={i}>{str(item.text)}</li> : null))}
              </ul>
            </section>
          )
        },

        code: ({ node }: Args): ReactNode => {
          const fields = isRec(node.fields) ? node.fields : {}
          return (
            <CodeBlock
              code={str(fields.code)}
              language={str(fields.language) || 'text'}
              filename={str(fields.filename) || null}
              highlightLines={toLines(fields.highlightLines)}
            />
          )
        },

        youtube: ({ node }: Args): ReactNode => {
          const fields = isRec(node.fields) ? node.fields : {}
          const videoId = str(fields.videoId)
          if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
            logRenderError({ articleId, blockType: 'youtube' })
            return null
          }
          return <YouTubeFacade videoId={videoId} title={str(fields.title)} poster={toImageData(fields.poster)} />
        },
      },

      // Any node or block type without a converter is omitted and logged (3.11).
      unknown: ({ node }: Args): ReactNode => {
        const fields = isRec(node.fields) ? node.fields : {}
        const blockType =
          (node.type === 'block' || node.type === 'inlineBlock') && str(fields.blockType)
            ? str(fields.blockType)
            : str(node.type) || 'unknown'
        logRenderError({ articleId, blockType })
        return null
      },
    }) as Converters
}

/** Server component. Renders stored Lexical content with the site's converters. */
export function RichText({ data, articleId, className }: RichTextProps) {
  return (
    <PayloadRichText
      data={data as ComponentProps<typeof PayloadRichText>['data']}
      converters={createConverters(articleId)}
      className={className ?? 'rt'}
    />
  )
}
