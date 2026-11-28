/**
 * Public URL of a stored media file: MEDIA_BASE_URL + filename (default `/media/<file>`).
 *
 * Payload's own `url` field points at `/api/media/file/<file>`, which goes through the app and,
 * in production, through nginx's admin password gate on `/api/`. Public pages must never use it;
 * nginx serves `/media/` straight from disk.
 */
import { config } from './config'

export function publicMediaUrl(filename: string): string {
  const base = (config.mediaBaseUrl || '/media').replace(/\/+$/, '')
  return `${base}/${encodeURIComponent(filename)}`
}

/** Filename first (public path), Payload's `url` only as a last resort. Empty when neither exists. */
export function mediaSrc(media: { filename?: unknown; url?: unknown }): string {
  if (typeof media.filename === 'string' && media.filename !== '') return publicMediaUrl(media.filename)
  return typeof media.url === 'string' ? media.url : ''
}
