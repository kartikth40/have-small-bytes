/**
 * Development only: serves uploaded files from MEDIA_DIR under /media/<file>, like nginx does in
 * production (`location /media/` with `alias /opt/hsb/shared/media/`). Returns 404 in production,
 * where nginx answers /media/ before a request reaches Node.
 *
 * Rejects any path that resolves outside MEDIA_DIR. Only image types Payload stores are served.
 */
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'

import { config } from '@/lib/config'

const TYPES: Record<string, string> = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
}

const notFound = () => new Response('Not found', { status: 404 })

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }): Promise<Response> {
  if (process.env.NODE_ENV === 'production' || !config.mediaDir) return notFound()

  const { path: parts } = await ctx.params
  const root = path.resolve(config.mediaDir)
  const target = path.resolve(root, ...parts.map((p) => decodeURIComponent(p)))
  if (target !== root && !target.startsWith(root + path.sep)) return notFound()

  const type = TYPES[path.extname(target).toLowerCase()]
  if (!type) return notFound()

  try {
    const info = await stat(target)
    if (!info.isFile()) return notFound()
    const body = await readFile(target)
    return new Response(new Uint8Array(body), {
      headers: { 'Content-Type': type, 'Content-Length': String(info.size), 'Cache-Control': 'no-cache' },
    })
  } catch {
    return notFound()
  }
}
