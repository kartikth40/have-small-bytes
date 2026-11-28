export interface RedirectEntry {
  from: string
  to: string
}

export type RedirectPlanErrorCode = 'invalid-path' | 'old-path-redirected-elsewhere'

export class RedirectPlanError extends Error {
  readonly code: RedirectPlanErrorCode

  constructor(code: RedirectPlanErrorCode, message: string) {
    super(message)
    this.name = 'RedirectPlanError'
    this.code = code
  }
}

export interface RedirectPlan {
  /** The full redirect set after the rename. */
  redirects: RedirectEntry[]
  /** Rows to create or update (keyed by `from`). */
  upserts: RedirectEntry[]
  /** `from` values of rows to delete. */
  deletes: string[]
}

const isPath = (value: string): boolean => typeof value === 'string' && value.startsWith('/')

/**
 * Plans the redirect set after a published path changes from `oldPath` to `newPath`.
 *
 * - `oldPath` redirects to `newPath`.
 * - Existing redirects that targeted `oldPath` are rewritten to `newPath` (no chains).
 * - A redirect whose `from` equals `newPath` is removed (rename back, no self loops).
 * - Throws `RedirectPlanError` when `oldPath` is already redirected to a different target.
 */
export function planRedirectUpdate(
  existing: readonly RedirectEntry[],
  oldPath: string,
  newPath: string,
): RedirectPlan {
  if (!isPath(oldPath) || !isPath(newPath)) {
    throw new RedirectPlanError('invalid-path', 'Redirect paths must start with "/".')
  }

  if (oldPath === newPath) {
    return { redirects: existing.map((r) => ({ ...r })), upserts: [], deletes: [] }
  }

  const current = existing.find((r) => r.from === oldPath)
  if (current && current.to !== newPath) {
    throw new RedirectPlanError(
      'old-path-redirected-elsewhere',
      `The path "${oldPath}" already redirects to "${current.to}". Remove or edit that redirect before renaming.`,
    )
  }

  const upserts: RedirectEntry[] = []
  const deletes: string[] = []
  const redirects: RedirectEntry[] = []

  for (const row of existing) {
    if (row.from === oldPath) continue // replaced below by oldPath -> newPath
    if (row.from === newPath) {
      deletes.push(row.from)
      continue
    }
    if (row.to === oldPath) {
      const rewritten = { from: row.from, to: newPath }
      upserts.push(rewritten)
      redirects.push(rewritten)
      continue
    }
    redirects.push({ ...row })
  }

  const added: RedirectEntry = { from: oldPath, to: newPath }
  redirects.push(added)
  if (!current) upserts.push(added)

  return { redirects, upserts, deletes }
}
