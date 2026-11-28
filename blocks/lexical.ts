import {
  BlockquoteFeature,
  BlocksFeature,
  BoldFeature,
  HeadingFeature,
  InlineToolbarFeature,
  ItalicFeature,
  lexicalEditor,
  OrderedListFeature,
  ParagraphFeature,
  UnorderedListFeature,
  UploadFeature,
} from '@payloadcms/richtext-lexical'

import { Callout } from './Callout'
import { Code } from './Code'
import { Figure } from './Figure'
import { KeyTakeaways } from './KeyTakeaways'
import { hsbLinkFeature } from './linkFeature'
import { YouTube } from './YouTube'

/**
 * Article editor (design section 4). No HTML-embed or raw-code feature is registered (13.12).
 * Block slugs: figure, callout, keyTakeaways, code, youtube.
 */
export const hsbEditor = lexicalEditor({
  features: () => [
    ParagraphFeature(),
    HeadingFeature({ enabledHeadingSizes: ['h2', 'h3', 'h4'] }),
    BoldFeature(),
    ItalicFeature(),
    hsbLinkFeature(),
    BlockquoteFeature(),
    UnorderedListFeature(),
    OrderedListFeature(),
    UploadFeature({
      enabledCollections: ['media'],
      collections: {
        media: { fields: [{ name: 'caption', type: 'text', maxLength: 300 }] },
      },
    }),
    BlocksFeature({ blocks: [Figure, Callout, KeyTakeaways, Code, YouTube] }),
    InlineToolbarFeature(),
  ],
})
