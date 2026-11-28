'use client'

import { AVATAR_IDS, readerAvatarSrc, swapToFallback } from '@/lib/placeholders'

const LAST_RESORT = `/avatars/${AVATAR_IDS[0]}.svg`

/**
 * Round reader avatar from `/avatars/<avatarId>.svg`. Readers without a (valid) avatar get a stable
 * built-in one picked from their name; if the file fails to load, the first built-in avatar is shown.
 */
export function Avatar({ avatarId, name, size }: { avatarId: string | null | undefined; name: string; size: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- local fixed avatar, no optimizer
    <img
      src={readerAvatarSrc(avatarId, name)}
      width={size}
      height={size}
      alt=""
      onError={swapToFallback(LAST_RESORT)}
      style={{ borderRadius: '50%', display: 'block', flex: 'none' }}
    />
  )
}
