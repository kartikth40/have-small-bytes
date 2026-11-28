'use client'

import { useState } from 'react'

import { CmsImage, type CmsImageData } from '../CmsImage'

export type YouTubeFacadeProps = {
  videoId: string
  title: string
  poster?: CmsImageData | null
}

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

/**
 * Click-to-load player (Requirement 3.9). Before the click there is no iframe, no script and no
 * request to YouTube. After the click the iframe loads from the privacy-enhanced domain.
 */
export function YouTubeFacade({ videoId, title, poster }: YouTubeFacadeProps) {
  const [active, setActive] = useState(false)
  if (!VIDEO_ID.test(videoId)) return null

  if (active) {
    return (
      <div className="rt-youtube rt-youtube--active">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1`}
          title={title}
          loading="lazy"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    )
  }

  return (
    <div className="rt-youtube">
      <button type="button" className="rt-youtube__button" onClick={() => setActive(true)} aria-label={`Play video: ${title}`}>
        {poster ? <CmsImage image={{ ...poster, decorative: true }} /> : null}
        <span className="rt-youtube__title" aria-hidden="true" data-title={title} />
        <span className="rt-youtube__play" aria-hidden="true" />
      </button>
    </div>
  )
}
