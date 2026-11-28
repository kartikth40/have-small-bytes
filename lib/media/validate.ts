import { statfs } from 'node:fs/promises'

import { MEDIA_LICENSES, validateAlt } from './rules'

/** Maximum upload size: 15 MB (Requirement 5.9). */
export const MAX_UPLOAD_BYTES = 15_728_640

/** Accepted upload MIME types. SVG is rejected at launch (D-5, Requirement 5.10). */
export const ACCEPTED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
] as const

export const LICENSE_VALUES: readonly string[] = MEDIA_LICENSES.map((l) => l.value)

export type CheckResult = { ok: true } | { ok: false; error: string }

export interface MediaInput {
  alt?: unknown
  decorative?: unknown
  license?: unknown
  /** Upload metadata, when a file is present. */
  file?: { size: number; mimeType: string } | null
}

/** Validates alt text and license (5.2, 5.4), and the upload when present (5.9, 5.10). */
export function validateMediaInput(input: MediaInput): CheckResult {
  const alt = validateAlt(input.alt, input.decorative)
  if (alt !== true) return { ok: false, error: alt }

  if (input.license !== undefined && input.license !== null && input.license !== '') {
    if (typeof input.license !== 'string' || !LICENSE_VALUES.includes(input.license)) {
      return {
        ok: false,
        error: `License must be one of: ${LICENSE_VALUES.join(', ')}`,
      }
    }
  }

  if (input.file) return checkUpload(input.file)
  return { ok: true }
}

/** Checks size and MIME type of an upload. SVG is rejected as unsanitised (D-5, 5.10). */
export function checkUpload(file: { size: number; mimeType: string }): CheckResult {
  const mime = (file.mimeType ?? '').split(';')[0]?.trim().toLowerCase() ?? ''
  if (mime === 'image/svg+xml' || mime === 'image/svg') {
    return {
      ok: false,
      error: 'SVG uploads are not accepted because SVG files are unsanitised. Upload a JPEG, PNG, WebP, AVIF or GIF image',
    }
  }
  if (!(ACCEPTED_IMAGE_MIME_TYPES as readonly string[]).includes(mime)) {
    return {
      ok: false,
      error: `Unsupported file type. Accepted types: ${ACCEPTED_IMAGE_MIME_TYPES.join(', ')}`,
    }
  }
  if (!Number.isFinite(file.size) || file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: `File is too large. The size limit is ${MAX_UPLOAD_BYTES} bytes (15 MB)` }
  }
  return { ok: true }
}

/** Refuses the upload if and only if free space is below the threshold (5.13). */
export function diskGuard(freeBytes: number, minBytes: number): CheckResult {
  if (freeBytes < minBytes) {
    return { ok: false, error: 'Disk space is low. The upload was refused' }
  }
  return { ok: true }
}

/** Returns free bytes available to unprivileged users on the filesystem holding `dir`. */
export async function getFreeDiskBytes(dir: string): Promise<number> {
  const stats = await statfs(dir)
  return Number(stats.bavail) * Number(stats.bsize)
}

/**
 * Checks free disk space for the Media_Directory. `readFreeBytes` is injectable so tests
 * can supply a fake value.
 */
export async function checkDisk(
  dir: string,
  minBytes: number,
  readFreeBytes: (dir: string) => Promise<number> = getFreeDiskBytes,
): Promise<CheckResult> {
  return diskGuard(await readFreeBytes(dir), minBytes)
}
