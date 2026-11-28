import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { config } from '@/lib/config'

// Development only: in production the web server serves MEDIA_DIR directly.
export const dynamic = 'force-dynamic'

const CONTENT_TYPES: Record<string, string> = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
}

const notFound = () => new Response('Not found', { status: 404 })

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  if (process.env.NODE_ENV === 'production') return notFound()

  const { path: segments } = await context.params
  const root = path.resolve(config.mediaDir)
  let requested: string
  try {
    requested = path.resolve(root, ...segments.map((s) => decodeURIComponent(s)))
  } catch {
    return notFound()
  }
  if (requested.includes('\0') || !requested.startsWith(root + path.sep)) return notFound()

  const contentType = CONTENT_TYPES[path.extname(requested).toLowerCase()]
  if (!contentType) return notFound()

  try {
    const data = await readFile(requested)
    return new Response(new Uint8Array(data), {
      headers: { 'Content-Type': contentType, 'Cache-Control': 'no-store' },
    })
  } catch {
    return notFound()
  }
}
