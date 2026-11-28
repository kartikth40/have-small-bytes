/**
 * Fallback images (plain module: usable on server and client).
 *
 * - Post covers: one abstract SVG per category colour in public/placeholders/cover-<colour>.svg,
 *   used when a post has no cover and when any image fails to load.
 * - Avatars: one of the 12 built-in public/avatars/avatar-NN.svg, chosen from the name so the same
 *   person always gets the same picture; the site logo for the author.
 */
import { isCategoryColor, type CategoryColor } from './categoryColors'

export const PLACEHOLDER_WIDTH = 1600
export const PLACEHOLDER_HEIGHT = 900

export const AVATAR_IDS = Array.from({ length: 12 }, (_, i) => `avatar-${String(i + 1).padStart(2, '0')}`)

/** Logo used when the author has no avatar or it fails to load. */
export const AUTHOR_FALLBACK_SRC = '/icon.png'

/** Cover placeholder for a category colour; slate for anything unknown. */
export function coverPlaceholderSrc(color?: string | null): string {
  const c: CategoryColor = isCategoryColor(color) ? color : 'slate'
  return `/placeholders/cover-${c}.svg`
}

/** Placeholder in the image shape CmsImage renders (decorative: it carries no content). */
export function coverPlaceholder(color?: string | null) {
  return {
    src: coverPlaceholderSrc(color),
    width: PLACEHOLDER_WIDTH,
    height: PLACEHOLDER_HEIGHT,
    alt: '',
    decorative: true,
  }
}

/** Stable built-in avatar id for a name (31-multiplier string hash). */
export function defaultAvatarId(name: string | null | undefined): string {
  const key = (name ?? '').trim().toLowerCase()
  let hash = 0
  for (let i = 0; i < key.length; i += 1) hash = (hash * 31 + key.charCodeAt(i)) >>> 0
  return AVATAR_IDS[hash % AVATAR_IDS.length]!
}

/** The reader's chosen avatar when valid, otherwise the stable default for their name. */
export function readerAvatarSrc(avatarId: string | null | undefined, name?: string | null): string {
  const id = avatarId && AVATAR_IDS.includes(avatarId) ? avatarId : defaultAvatarId(name)
  return `/avatars/${id}.svg`
}

/**
 * `onError` handler for <img>: switches the element to `fallbackSrc` once (marked with
 * `data-fallback`, so a failing fallback cannot loop). Use only in client components.
 */
export function swapToFallback(fallbackSrc: string) {
  return (event: { currentTarget: HTMLImageElement }) => {
    const img = event.currentTarget
    if (img.dataset.fallback === '1') return
    img.dataset.fallback = '1'
    img.removeAttribute('srcset')
    img.src = fallbackSrc
  }
}

/** Shown when an avatar file itself fails to load. */
export const LAST_RESORT_AVATAR = `/avatars/${AVATAR_IDS[0]}.svg`
