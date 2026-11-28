'use client'

import { coverPlaceholderSrc, swapToFallback } from '@/lib/placeholders'

/** Narrow subset of `MediaView` used for rendering. */
export type CmsImageData = {
  src: string
  width: number | null
  height: number | null
  alt?: string | null
  decorative?: boolean
}

export type CmsImageProps = {
  image: CmsImageData
  /** Above-the-fold image: eager loading and high fetch priority. */
  eager?: boolean
  className?: string
  sizes?: string
  /** Shown instead when the image fails to load. Default: the neutral cover placeholder. */
  fallbackSrc?: string
}

/**
 * Plain <img> (the image optimizer is off by design, D-18) with a fallback: when the file fails to
 * load, the element switches to `fallbackSrc` once. Images that already failed before hydration
 * are caught in the ref callback (`complete` with no pixels). No React state, so no re-render.
 */
export function CmsImage({ image, eager = false, className, sizes, fallbackSrc = coverPlaceholderSrc() }: CmsImageProps) {
  const alt = image.decorative ? '' : (image.alt ?? '')
  const onError = swapToFallback(fallbackSrc)
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the image optimizer is off by design (D-18)
    <img
      ref={(el) => {
        if (el && el.complete && el.naturalWidth === 0 && el.getAttribute('src')) onError({ currentTarget: el })
      }}
      src={image.src}
      width={image.width ?? undefined}
      height={image.height ?? undefined}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : undefined}
      decoding="async"
      sizes={sizes}
      className={className}
      onError={onError}
    />
  )
}
