import {
  BoldFeature,
  ItalicFeature,
  lexicalEditor,
  OrderedListFeature,
  ParagraphFeature,
  UnorderedListFeature,
} from '@payloadcms/richtext-lexical'

import { hsbLinkFeature } from './linkFeature'

import type { Block } from 'payload'

/** Callout body editor: bold, italic, links and lists only (design section 4). */
const calloutEditor = lexicalEditor({
  features: () => [
    ParagraphFeature(),
    BoldFeature(),
    ItalicFeature(),
    hsbLinkFeature(),
    UnorderedListFeature(),
    OrderedListFeature(),
  ],
})

export const Callout: Block = {
  slug: 'callout',
  labels: { singular: 'Callout', plural: 'Callouts' },
  fields: [
    {
      name: 'variant',
      type: 'select',
      required: true,
      options: [
        { label: 'Note', value: 'note' },
        { label: 'Tip', value: 'tip' },
        { label: 'Warning', value: 'warning' },
        { label: 'Definition', value: 'definition' },
      ],
    },
    { name: 'body', type: 'richText', required: true, editor: calloutEditor },
  ],
}
