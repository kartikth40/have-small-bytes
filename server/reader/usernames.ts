/**
 * Username availability (Reader `displayName`, compared by `usernameKey`, lib/username.ts).
 *
 * The taken names are cached in memory for 10 minutes: one query loads every key, and the live
 * check in the forms, sign-up and profile edits read that snapshot. Names registered or renamed
 * through this process are added at once, and a Reader's previous name stays reserved for them
 * until the next reload, so nobody can grab it right after a rename. The database's unique index
 * on `display_name_key` is the final guard (a stale snapshot or a concurrent sign-up loses there).
 *
 * Server-only module.
 */
import 'server-only'

import { RESERVED_USERNAMES, USERNAME_RESERVED_MESSAGE, USERNAME_TAKEN_MESSAGE, usernameKey } from '@/lib/username'
import { FieldHttpError } from '@/server/http'

import { getPool } from './notifications'

const TTL_MS = 10 * 60 * 1000

/** key -> reader id that holds it. */
type Snapshot = { at: number; owners: Map<string, string> }

let snapshot: Snapshot | null = null
let inflight: Promise<Snapshot> | null = null

// Computed from display_name too, so rows saved before `display_name_key` existed still count.
const TAKEN_SQL = 'SELECT id, display_name, display_name_key FROM readers'

async function load(): Promise<Snapshot> {
  const pool = await getPool()
  const result = await pool.query<{ id: number; display_name: string | null; display_name_key: string | null }>(TAKEN_SQL)
  const owners = new Map<string, string>()
  for (const row of result.rows) {
    const id = String(row.id)
    if (row.display_name_key) owners.set(row.display_name_key, id)
    if (row.display_name) owners.set(usernameKey(row.display_name), id)
  }
  return { at: Date.now(), owners }
}

async function current(): Promise<Snapshot> {
  if (snapshot && Date.now() - snapshot.at < TTL_MS) return snapshot
  inflight ??= load()
    .then((fresh) => {
      // Keep names claimed while the reload ran.
      if (snapshot) for (const [key, id] of snapshot.owners) if (!fresh.owners.has(key)) fresh.owners.set(key, id)
      snapshot = fresh
      return fresh
    })
    .finally(() => {
      inflight = null
    })
  return inflight
}

export type Availability = { available: true } | { available: false; reason: 'taken' | 'reserved' }

/** Whether `name` is free for `readerId` (their own current name counts as free). */
export async function checkUsername(name: string, readerId?: number | string | null): Promise<Availability> {
  const key = usernameKey(name)
  if (RESERVED_USERNAMES.has(key)) return { available: false, reason: 'reserved' }
  const owner = (await current()).owners.get(key)
  if (owner === undefined) return { available: true }
  if (readerId !== undefined && readerId !== null && owner === String(readerId)) return { available: true }
  return { available: false, reason: 'taken' }
}

/** Throws 409 with a `displayName` field error unless the name is free for this Reader. */
export async function assertUsernameAvailable(name: string, readerId?: number | string | null): Promise<void> {
  const result = await checkUsername(name, readerId)
  if (result.available) return
  throw usernameConflict(result.reason)
}

export function usernameConflict(reason: 'taken' | 'reserved' = 'taken'): FieldHttpError {
  return new FieldHttpError(409, [
    { field: 'displayName', reason: reason === 'reserved' ? USERNAME_RESERVED_MESSAGE : USERNAME_TAKEN_MESSAGE },
  ])
}

/** Records a successful sign-up or rename in the snapshot (the old name stays held by the same Reader). */
export function rememberUsername(name: string, readerId: number | string): void {
  snapshot?.owners.set(usernameKey(name), String(readerId))
}

/** True when a write failed on the `display_name_key` unique index. */
export function isUsernameUniqueViolation(error: unknown): boolean {
  const text = JSON.stringify(
    error && typeof error === 'object'
      ? { m: (error as { message?: unknown }).message, d: (error as { data?: unknown }).data, c: (error as { cause?: unknown }).cause }
      : String(error),
  )
  return /display_?name_?key/i.test(text)
}
