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
}

export function CmsImage({ image, eager = false, className, sizes }: CmsImageProps) {
  const alt = image.decorative ? '' : (image.alt ?? '')
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the image optimizer is off by design (D-18)
    <img
      src={image.src}
      width={image.width ?? undefined}
      height={image.height ?? undefined}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : undefined}
      decoding="async"
      sizes={sizes}
      className={className}
    />
  )
}
