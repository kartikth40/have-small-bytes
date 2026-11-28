import type { Block } from 'payload'

export const KeyTakeaways: Block = {
  slug: 'keyTakeaways',
  labels: { singular: 'Key takeaways', plural: 'Key takeaways' },
  fields: [
    {
      name: 'items',
      type: 'array',
      required: true,
      minRows: 1,
      maxRows: 8,
      fields: [{ name: 'text', type: 'text', required: true, minLength: 1, maxLength: 200 }],
    },
  ],
}
