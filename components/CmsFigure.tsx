import { CmsImage, type CmsImageData } from './CmsImage'

export type CmsFigureProps = {
  image: CmsImageData & { caption?: string | null }
  eager?: boolean
  className?: string
}

export function CmsFigure({ image, eager = false, className }: CmsFigureProps) {
  return (
    <figure className={className}>
      <CmsImage image={image} eager={eager} />
      {image.caption ? <figcaption>{image.caption}</figcaption> : null}
    </figure>
  )
}
