import { LinkFeature } from '@payloadcms/richtext-lexical'

import { safeHref } from '../lib/safeHref'

/**
 * Link feature whose URL field rejects unsafe schemes (Requirement 13.12).
 * Rendering also passes every URL through `safeHref`, so this is defence in depth at save time.
 */
export const hsbLinkFeature = () =>
  LinkFeature({
    fields: ({ defaultFields }) =>
      defaultFields.map((field) => {
        if (!('name' in field) || field.name !== 'url' || field.type !== 'text') return field
        type Validate = (value: unknown, options: unknown) => string | true | Promise<string | true>
        const baseValidate = field.validate as Validate | undefined
        const validate: Validate = (value, options) => {
          if (typeof value === 'string' && value.trim() !== '' && safeHref(value) !== value.trim()) {
            return 'Only http, https, mailto and relative links are allowed.'
          }
          return baseValidate ? baseValidate(value, options) : true
        }
        // The text field type is a union (hasMany true | false) with different validate signatures;
        // the URL field is single-valued, so the cast keeps the original field type.
        return { ...field, validate } as unknown as typeof field
      }),
  })
