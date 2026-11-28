import { mkdir, unlink } from 'node:fs/promises'
import path from 'node:path'

import { APIError } from 'payload'
import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionAfterErrorHook,
  CollectionBeforeChangeHook,
  CollectionBeforeDeleteHook,
  CollectionBeforeOperationHook,
  CollectionConfig,
} from 'payload'

import { config } from '../lib/config'
import { hash12 } from '../lib/media/naming'
import {
  ALT_MAX,
  CAPTION_MAX,
  MAX_IMAGE_WIDTH,
  MEDIA_LICENSES,
  validateAlt,
  validateSourceUrl,
  WEBP_QUALITY,
} from '../lib/media/rules'
import { ACCEPTED_IMAGE_MIME_TYPES, checkDisk, checkUpload } from '../lib/media/validate'
import { findReferencingPosts, revalidateReferencingArticles, unlinkExactFile } from '../server/media-guard'

import { isEditor } from './access/isEditor'

/** `req.context` key holding the filename Payload generated for this request's upload (5.11). */
const STORED_FILENAME_KEY = 'mediaStoredFilename'

/** Optional text capped at `max` characters. */
const validateMaxLength =
  (label: string, max: number) =>
  (value: unknown): true | string =>
    typeof value === 'string' && value.length > max ? `${label} must be at most ${max} characters` : true

/** File extension for a declared MIME type. Payload replaces it with `webp` after re-encoding. */
function extensionForMime(mimeType: string): string {
  const mime = mimeType.split(';')[0]?.trim().toLowerCase() ?? ''
  if (mime === 'image/jpeg') return 'jpg'
  const sub = mime.startsWith('image/') ? mime.slice('image/'.length) : ''
  return /^[a-z0-9]+$/.test(sub) ? sub : 'bin'
}

/**
 * `beforeOperation` (create, update): size and MIME check (5.9, 5.10), disk guard (5.13),
 * refusal of crop and focal-point edits, and the content-hashed filename (5.5).
 *
 * Payload re-encodes the upload to WebP after this hook. `generateFileData()` then names the
 * file `getSanitizedUploadFilename(req.file.name, 'webp')`, so `<hash12>.<ext>` becomes
 * `<hash12>.webp`, and `getSafeFileName()` appends `-1`, `-2` if that name already exists.
 */
const prepareUpload: CollectionBeforeOperationHook = async ({ args, operation, req }) => {
  if (operation !== 'create' && operation !== 'update') return args

  // Crop and focal-point edits re-upload over an existing filename (`overwriteExistingFiles`).
  const uploadEdits = (req.query as Record<string, unknown> | undefined)?.uploadEdits
  if (uploadEdits !== undefined && uploadEdits !== null && uploadEdits !== '') {
    throw new APIError('Image edits (crop or focal point) are not supported for media', 400, null, true)
  }

  // Focal-point values in the body also trigger a re-upload over the existing file on update.
  let nextArgs = args
  const data = (args as { data?: unknown }).data
  if (data && typeof data === 'object' && ('focalX' in data || 'focalY' in data)) {
    const rest: Record<string, unknown> = { ...(data as Record<string, unknown>) }
    delete rest.focalX
    delete rest.focalY
    nextArgs = { ...args, data: rest } as typeof args
  }

  const file = req.file
  if (!file) return nextArgs

  const upload = checkUpload({ size: file.size, mimeType: file.mimetype })
  if (!upload.ok) {
    const status = upload.error.startsWith('File is too large') ? 413 : 415
    throw new APIError(upload.error, status, null, true)
  }

  // Payload creates the directory later anyway; statfs needs it to exist.
  await mkdir(config.mediaDir, { recursive: true })
  const disk = await checkDisk(config.mediaDir, config.minFreeDiskBytes)
  if (!disk.ok) throw new APIError(disk.error, 507, null, true)

  // `useTempFiles` is off, so `file.data` holds the uploaded bytes.
  if (!file.data || file.data.length === 0) {
    throw new APIError('The uploaded file is empty', 400, null, true)
  }
  file.name = `${hash12(file.data)}.${extensionForMime(file.mimetype)}`

  return nextArgs
}

/**
 * `beforeChange`: runs after `generateFileData()` produced the final filename and before the
 * file is written. Records it so `afterError` can remove the file if the request fails (5.11).
 */
const recordStoredFilename: CollectionBeforeChangeHook = ({ data, req }) => {
  if (req.file && data && typeof data.filename === 'string' && data.filename !== '') {
    req.context[STORED_FILENAME_KEY] = data.filename
  }
  return data
}

/**
 * `afterError`: removes the file written for a failed request when no `media` row holds that
 * exact filename (5.11). Never removes by pattern. Runs for REST requests (the Admin_Panel).
 */
const removeOrphanedUpload: CollectionAfterErrorHook = async ({ req }) => {
  const filename = req.context?.[STORED_FILENAME_KEY]
  if (typeof filename !== 'string' || filename === '') return
  if (filename !== path.basename(filename) || filename.includes('..')) return

  try {
    // No `req`: the request's transaction has already been rolled back.
    const { totalDocs } = await req.payload.count({
      collection: 'media',
      overrideAccess: true,
      where: { filename: { equals: filename } },
    })
    if (totalDocs > 0) return

    await unlink(path.join(config.mediaDir, filename))
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code === 'ENOENT') return
    req.payload.logger.error({ err, msg: `Failed to remove orphaned media file ${filename}` })
  }
}

/**
 * `beforeDelete`: blocks deleting a media record that any Article references, in a current row
 * or in the latest draft (5.19, 5.20). The error states the number of referencing Articles.
 */
const blockDeleteWhenReferenced: CollectionBeforeDeleteHook = async ({ id, req }) => {
  const { count } = await findReferencingPosts(req.payload, id, req, 0)
  if (count > 0) {
    throw new APIError(
      `This image is used in ${count} ${count === 1 ? 'Article' : 'Articles'} and cannot be deleted. Remove it from ${count === 1 ? 'that Article' : 'those Articles'} first.`,
      400,
      null,
      true,
    )
  }
}

/** `afterDelete`: safety net that unlinks exactly this record's `filename`, never a pattern (5.21). */
const unlinkDeletedFile: CollectionAfterDeleteHook = async ({ doc, req }) => {
  try {
    await unlinkExactFile(config.mediaDir, (doc as { filename?: unknown }).filename)
  } catch (err) {
    req.payload.logger.error({ err, msg: 'Failed to remove deleted media file' })
  }
}

/**
 * `afterChange`: when the file was replaced (`filename` changed), revalidates the pages of the
 * Articles that reference this media (5.22). Guarded by `context.skipRevalidate` and try/catch.
 */
const revalidateOnFileReplace: CollectionAfterChangeHook = async ({ doc, previousDoc, operation, req, context }) => {
  if (operation !== 'update' || context?.skipRevalidate) return doc
  const before = (previousDoc as { filename?: unknown } | undefined)?.filename
  const after = (doc as { filename?: unknown }).filename
  if (typeof before !== 'string' || typeof after !== 'string' || before === after) return doc
  try {
    await revalidateReferencingArticles(req.payload, doc.id, req)
  } catch (err) {
    req.payload.logger.error({ err, msg: 'media-replaced: revalidation failed' })
  }
  return doc
}

/**
 * Media library. One Stored_Image per upload (D-18): Payload's built-in processing rotates,
 * resizes to at most 1600 px wide without enlargement, re-encodes to WebP and drops metadata.
 */
export const Media: CollectionConfig = {
  slug: 'media',
  admin: { useAsTitle: 'filename' },
  access: {
    create: isEditor,
    read: () => true,
    update: isEditor,
    delete: isEditor,
  },
  upload: {
    staticDir: config.mediaDir,
    mimeTypes: [...ACCEPTED_IMAGE_MIME_TYPES],
    resizeOptions: { width: MAX_IMAGE_WIDTH, withoutEnlargement: true },
    // `withMetadata` is left unset so Sharp drops EXIF, GPS, XMP, IPTC and ICC data.
    formatOptions: { format: 'webp', options: { quality: WEBP_QUALITY } },
    focalPoint: false,
    crop: false,
    filesRequiredOnCreate: true,
  },
  hooks: {
    beforeOperation: [prepareUpload],
    beforeChange: [recordStoredFilename],
    beforeDelete: [blockDeleteWhenReferenced],
    afterDelete: [unlinkDeletedFile],
    afterChange: [revalidateOnFileReplace],
    afterError: [removeOrphanedUpload],
  },
  fields: [
    {
      name: 'usedIn',
      type: 'ui',
      admin: { components: { Field: '/components/admin/UsedIn#UsedIn' } },
    },
    {
      name: 'alt',
      type: 'text',
      maxLength: ALT_MAX,
      validate: (value: unknown, { siblingData }: { siblingData?: unknown }) =>
        validateAlt(value, (siblingData as { decorative?: unknown } | undefined)?.decorative),
    },
    { name: 'decorative', type: 'checkbox', defaultValue: false },
    {
      name: 'caption',
      type: 'text',
      maxLength: CAPTION_MAX,
      validate: validateMaxLength('Caption', CAPTION_MAX),
    },
    { name: 'credit', type: 'text' },
    { name: 'sourceUrl', type: 'text', validate: validateSourceUrl },
    {
      name: 'license',
      type: 'select',
      options: [...MEDIA_LICENSES],
    },
  ],
}
