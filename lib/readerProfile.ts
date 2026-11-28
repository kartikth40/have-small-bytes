/**
 * Public Reader profile: limits, social platforms and the shape shown on the comment hover card.
 * Shared by the profile form (client), the PATCH /api/user schema (server) and the comment reads.
 * Plain module: no server-only imports.
 *
 * Social links are usernames on fixed platforms; the site builds the URL, so a link labelled
 * "GitHub" always goes to github.com. The website must be https. The email address is public only
 * when the Reader ticks "Show my email" (`showEmail`).
 */

export const PROFILE_LIMITS = {
  bio: 160,
  bioLines: 4,
  location: 40,
  pronouns: 20,
  website: 200,
} as const

export type SocialKey = 'github' | 'x' | 'linkedin' | 'bluesky'

export type SocialPlatform = {
  key: SocialKey
  label: string
  /** Shown before the input, e.g. "github.com/". */
  prefix: string
  placeholder: string
  pattern: RegExp
  /** Shown when the pattern does not match. */
  rule: string
  url: (handle: string) => string
}

export const SOCIAL_PLATFORMS: readonly SocialPlatform[] = [
  {
    key: 'github',
    label: 'GitHub',
    prefix: 'github.com/',
    placeholder: 'username',
    pattern: /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/,
    rule: 'letters, digits and single hyphens, up to 39 characters',
    url: (h) => `https://github.com/${h}`,
  },
  {
    key: 'x',
    label: 'X',
    prefix: 'x.com/',
    placeholder: 'username',
    pattern: /^[A-Za-z0-9_]{1,15}$/,
    rule: 'letters, digits and underscores, up to 15 characters',
    url: (h) => `https://x.com/${h}`,
  },
  {
    key: 'linkedin',
    label: 'LinkedIn',
    prefix: 'linkedin.com/in/',
    placeholder: 'your-name',
    pattern: /^[A-Za-z0-9-]{3,100}$/,
    rule: 'letters, digits and hyphens, 3 to 100 characters',
    url: (h) => `https://www.linkedin.com/in/${h}`,
  },
  {
    key: 'bluesky',
    label: 'Bluesky',
    prefix: 'bsky.app/profile/',
    placeholder: 'name.bsky.social',
    pattern: /^(?=.{3,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/,
    rule: 'a handle such as name.bsky.social',
    url: (h) => `https://bsky.app/profile/${h}`,
  },
]

export type SocialLinks = Partial<Record<SocialKey, string>>

/** What anyone can see on a Reader's hover card (besides name, avatar and the Author badge). */
export type PublicProfile = {
  bio: string | null
  location: string | null
  pronouns: string | null
  website: string | null
  social: SocialLinks
  /** Only when the Reader chose to show it. */
  email: string | null
}

/**
 * Accepts `@name`, `name` or a pasted profile URL (`https://github.com/name`) and returns the bare
 * handle. Bluesky handles are lower-cased. Does not validate; see `SOCIAL_PLATFORMS[].pattern`.
 */
export function normaliseHandle(key: SocialKey, raw: string): string {
  let value = raw.trim().replace(/^@/, '')
  const platform = SOCIAL_PLATFORMS.find((p) => p.key === key)
  if (platform) {
    const bare = value.replace(/^https?:\/\//i, '').replace(/^www\./i, '')
    const prefix = platform.prefix.toLowerCase()
    const alt = key === 'x' ? 'twitter.com/' : null
    if (bare.toLowerCase().startsWith(prefix)) value = bare.slice(prefix.length)
    else if (alt && bare.toLowerCase().startsWith(alt)) value = bare.slice(alt.length)
  }
  value = value.replace(/^@/, '').replace(/[/?#].*$/, '')
  return key === 'bluesky' ? value.toLowerCase() : value
}

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g
const CONTROL_EXCEPT_NEWLINE = /[\u0000-\u0009\u000b-\u001f\u007f]/g

/** Single-line text: control characters and line breaks become spaces, runs of spaces collapse. */
export function cleanLine(raw: string): string {
  return raw.replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim()
}

/** Bio: keeps line breaks (at most PROFILE_LIMITS.bioLines lines), strips other control characters. */
export function cleanBio(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_EXCEPT_NEWLINE, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{2,}/g, '\n')
    .trim()
}

/**
 * Normalises a website to an https URL, or returns null when it is not acceptable
 * (other schemes, credentials, no dot in the host, too long). A missing scheme gets `https://`.
 */
export function normaliseWebsite(raw: string): string | null {
  const value = raw.trim()
  if (value === '') return null
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`
  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.')) return null
  const out = url.toString()
  return out.length <= PROFILE_LIMITS.website ? out : null
}

/** "example.com/blog" for display: no scheme, no `www.`, no trailing slash. */
export function websiteLabel(url: string): string {
  return url.replace(/^https:\/\//, '').replace(/^www\./, '').replace(/\/$/, '')
}

/** Raw reader columns (snake_case, from SQL) as used by the comment reads. */
export type ProfileColumns = {
  bio?: string | null
  location?: string | null
  pronouns?: string | null
  website?: string | null
  social_github?: string | null
  social_x?: string | null
  social_linkedin?: string | null
  social_bluesky?: string | null
  /** Already null unless the Reader opted in (the SQL uses CASE WHEN show_email). */
  public_email?: string | null
}

const orNull = (v: string | null | undefined): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)

export function toPublicProfile(row: ProfileColumns): PublicProfile {
  const social: SocialLinks = {}
  const entries: [SocialKey, string | null | undefined][] = [
    ['github', row.social_github],
    ['x', row.social_x],
    ['linkedin', row.social_linkedin],
    ['bluesky', row.social_bluesky],
  ]
  for (const [key, value] of entries) {
    const handle = orNull(value)
    if (handle) social[key] = handle
  }
  return {
    bio: orNull(row.bio),
    location: orNull(row.location),
    pronouns: orNull(row.pronouns),
    website: orNull(row.website),
    social,
    email: orNull(row.public_email),
  }
}
