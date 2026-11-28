import type { Block } from 'payload'

export const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
])

/**
 * Extracts an 11-character video id from a bare id or a watch, youtu.be, embed or shorts URL.
 * Returns `null` when no valid id is found.
 */
export function extractYouTubeId(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const value = input.trim()
  if (YOUTUBE_ID.test(value)) return value

  let url: URL
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null

  const host = url.hostname.toLowerCase()
  let candidate: string | null = null

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    candidate = url.pathname.split('/')[1] ?? null
  } else if (YOUTUBE_HOSTS.has(host)) {
    const parts = url.pathname.split('/').filter(Boolean)
    if (parts[0] === 'watch') candidate = url.searchParams.get('v')
    else if (parts[0] === 'embed' || parts[0] === 'shorts') candidate = parts[1] ?? null
  }

  return candidate && YOUTUBE_ID.test(candidate) ? candidate : null
}

export const YouTube: Block = {
  slug: 'youtube',
  labels: { singular: 'YouTube video', plural: 'YouTube videos' },
  fields: [
    {
      name: 'videoId',
      type: 'text',
      required: true,
      admin: { description: 'Paste a YouTube link or an 11-character video id.' },
      hooks: {
        beforeValidate: [({ value }) => extractYouTubeId(value) ?? value],
      },
      validate: (value: unknown) =>
        typeof value === 'string' && YOUTUBE_ID.test(value)
          ? true
          : 'Enter a YouTube watch, youtu.be, embed or shorts link, or an 11-character video id.',
    },
    { name: 'title', type: 'text', required: true, maxLength: 200 },
    { name: 'poster', type: 'upload', relationTo: 'media' },
  ],
}
