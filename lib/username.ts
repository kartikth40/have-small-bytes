/**
 * Username (Reader `displayName`) uniqueness rules. Plain module: used by the Readers collection,
 * the server checks (server/reader/usernames.ts) and the live check in the forms.
 *
 * Two names are the same when their keys match: Unicode NFKC (full-width and ligature look-alikes
 * fold together), trimmed, inner whitespace collapsed, lower-cased. "Kartik  Thakur", "kartik thakur"
 * and "ＫＡＲＴＩＫ Thakur" are one name.
 */

export const USERNAME_MIN = 2
export const USERNAME_MAX = 50

export function usernameKey(name: string): string {
  return name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
}

/** Names nobody can register: they would look like the site or a system label. */
export const RESERVED_USERNAMES: ReadonlySet<string> = new Set(
  ['admin', 'administrator', 'moderator', 'mod', 'staff', 'support', 'system', 'root', 'author', 'editor', 'deleted', 'deleted reader', 'anonymous', 'null', 'undefined'].map(
    usernameKey,
  ),
)

export const USERNAME_TAKEN_MESSAGE = 'This username is taken. Try another one.'
export const USERNAME_RESERVED_MESSAGE = 'This username is reserved. Try another one.'
