import { isAbsoluteHttpUrl } from '../validators'

/**
 * Shared media rules. Imported by `collections/Media.ts` and `lib/media/validate.ts`
 * so the two never import each other (decision D-18).
 */

export const ALT_MAX = 300
export const CAPTION_MAX = 300

/** Longest side allowed for the Stored_Image: uploads are resized down to this width, never up. */
export const MAX_IMAGE_WIDTH = 1600

/** WebP quality of the Stored_Image. */
export const WEBP_QUALITY = 82

export const MEDIA_LICENSES = [
  { label: 'own work', value: 'own-work' },
  { label: 'CC-BY', value: 'cc-by' },
  { label: 'CC0', value: 'cc0' },
  { label: 'public domain', value: 'public-domain' },
  { label: 'licensed', value: 'licensed' },
  { label: 'other', value: 'other' },
] as const

/** Alt text is required (1 to 300 characters) unless the image is decorative (5.2). */
export function validateAlt(value: unknown, decorative: unknown): true | string {
  const text = typeof value === 'string' ? value.trim() : ''
  if (typeof value === 'string' && value.length > ALT_MAX) {
    return `Alt text must be at most ${ALT_MAX} characters`
  }
  if (decorative === true) return true
  if (text.length < 1) return 'Alt text is required unless the image is marked decorative'
  return true
}

export function validateSourceUrl(value: unknown): true | string {
  if (value === undefined || value === null || value === '') return true
  if (typeof value !== 'string' || !isAbsoluteHttpUrl(value)) {
    return 'Source URL must be an absolute http or https URL'
  }
  return true
}
