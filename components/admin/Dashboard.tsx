import { Gutter } from '@payloadcms/ui'
import Link from 'next/link'
import type { AdminViewServerProps, PayloadRequest, Where } from 'payload'
import type { ReactNode } from 'react'

import { isEditorRequest } from '../../collections/access/isEditor'
import { collectContentMediaIds, toMediaId } from '../../lib/mediaRefs'
import { checkPublishable, type MediaAltInfo, type PublishRule } from '../../lib/publishChecklist'

/**
 * Admin_Panel dashboard (task 9.18, design section 6 "Dashboard", Requirement 4.18).
 * Replaces Payload's default dashboard view. Server component: every query runs through the
 * Local API with the signed-in Editor's request (`initPageResult.req`), so collection access applies.
 * The one exception is `payload-jobs`, whose built-in read access is `() => false`; it is read with
 * `overrideAccess: true` only after the Editor check, and only for scheduled-publish metadata.
 */

const PANEL_LIMIT = 10
const MISSING_SCAN = 100
const MISSING_RULES: readonly PublishRule[] = ['cover-alt', 'content-alt', 'excerpt']
const RULE_LABELS: Record<string, string> = {
  'cover-alt': 'cover image alt',
  'content-alt': 'image alt in content',
  excerpt: 'excerpt',
}

type PostRow = {
  id: number | string
  title?: string | null
  _status?: string | null
  updatedAt?: string | null
  publishedAt?: string | null
}

type ScheduledRow = { id: number | string; title: string; at: string }
type MissingRow = PostRow & { failed: PublishRule[] }

/** Monday 00:00:00.000 to Sunday 23:59:59.999 of the current week, in the server time zone (`TZ`). */
export function currentWeekRange(now: Date = new Date()): { start: Date; end: Date } {
  const daysSinceMonday = (now.getDay() + 6) % 7
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysSinceMonday, 0, 0, 0, 0)
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999)
  return { start, end }
}

const formatDate = (value: string | null | undefined): string => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
}

/** Postgres ids are numbers; job inputs store them as strings (Payload #10481). */
const toQueryId = (value: string): number | string => (/^\d+$/.test(value) ? Number(value) : value)

const titleOf = (post: { id: number | string; title?: string | null }): string =>
  post.title && post.title.trim() !== '' ? post.title : `Untitled (${post.id})`

async function findDrafts(req: PayloadRequest): Promise<PostRow[]> {
  const result = await req.payload.find({
    collection: 'posts',
    draft: true,
    where: { _status: { equals: 'draft' } },
    sort: '-updatedAt',
    limit: PANEL_LIMIT,
    depth: 0,
    select: { title: true, _status: true, updatedAt: true },
    overrideAccess: false,
    req,
  })
  return result.docs as unknown as PostRow[]
}

async function findRecentlyPublished(req: PayloadRequest): Promise<PostRow[]> {
  const result = await req.payload.find({
    collection: 'posts',
    draft: false,
    where: { _status: { equals: 'published' } },
    sort: '-publishedAt',
    limit: PANEL_LIMIT,
    depth: 0,
    select: { title: true, _status: true, publishedAt: true },
    overrideAccess: false,
    req,
  })
  return result.docs as unknown as PostRow[]
}

type ScheduleJob = {
  waitUntil?: string | null
  input?: { type?: string; doc?: { relationTo?: string; value?: number | string } } | null
}

/**
 * Pending `schedulePublish` jobs (Payload's built-in task behind `schedulePublish: true`) whose
 * `waitUntil` falls in the current week and that publish a post.
 */
async function findScheduledThisWeek(req: PayloadRequest): Promise<ScheduledRow[]> {
  const { start, end } = currentWeekRange()
  const where: Where = {
    and: [
      { taskSlug: { equals: 'schedulePublish' } },
      { completedAt: { exists: false } },
      { hasError: { not_equals: true } },
      { waitUntil: { greater_than_equal: start.toISOString() } },
      { waitUntil: { less_than_equal: end.toISOString() } },
    ],
  }
  const jobs = await req.payload.find({
    collection: 'payload-jobs',
    where,
    sort: 'waitUntil',
    limit: 100,
    depth: 0,
    overrideAccess: true,
    req,
  })

  const atById = new Map<string, string>()
  for (const job of jobs.docs as unknown as ScheduleJob[]) {
    const input = job.input
    if (!input || (input.type !== undefined && input.type !== 'publish')) continue
    if (input.doc?.relationTo !== 'posts' || input.doc.value === undefined || !job.waitUntil) continue
    const key = String(input.doc.value)
    if (!atById.has(key)) atById.set(key, job.waitUntil)
  }
  if (atById.size === 0) return []

  const posts = await req.payload.find({
    collection: 'posts',
    draft: true,
    where: { id: { in: [...atById.keys()].map(toQueryId) } },
    limit: atById.size,
    depth: 0,
    select: { title: true },
    overrideAccess: false,
    req,
  })
  const titleById = new Map<string, string>()
  for (const post of posts.docs as unknown as PostRow[]) titleById.set(String(post.id), titleOf(post))

  return [...atById.entries()]
    .filter(([id]) => titleById.has(id))
    .map(([id, at]) => ({ id, title: titleById.get(id) ?? id, at }))
    .sort((a, b) => a.at.localeCompare(b.at))
}

type ChecklistPost = PostRow & { coverImage?: unknown; excerpt?: unknown; content?: unknown }

/** Latest 100 posts (latest version, draft or published) failing `cover-alt`, `content-alt` or `excerpt`. */
async function findMissingAltOrExcerpt(req: PayloadRequest): Promise<MissingRow[]> {
  const result = await req.payload.find({
    collection: 'posts',
    draft: true,
    sort: '-updatedAt',
    limit: MISSING_SCAN,
    depth: 0,
    select: { title: true, _status: true, updatedAt: true, coverImage: true, excerpt: true, content: true },
    overrideAccess: false,
    req,
  })
  const posts = result.docs as unknown as ChecklistPost[]

  const mediaIds = new Set<string>()
  for (const post of posts) {
    const cover = toMediaId(post.coverImage)
    if (cover !== undefined) mediaIds.add(String(cover))
    for (const id of collectContentMediaIds(post.content)) mediaIds.add(String(id))
  }

  const media = new Map<string, MediaAltInfo>()
  if (mediaIds.size > 0) {
    const found = await req.payload.find({
      collection: 'media',
      where: { id: { in: [...mediaIds].map(toQueryId) } },
      limit: mediaIds.size,
      pagination: false,
      depth: 0,
      select: { alt: true, decorative: true },
      overrideAccess: false,
      req,
    })
    for (const doc of found.docs as unknown as Array<{ id: number | string } & MediaAltInfo>) {
      media.set(String(doc.id), { alt: doc.alt, decorative: doc.decorative })
    }
  }

  const rows: MissingRow[] = []
  for (const post of posts) {
    const failed = checkPublishable(post, { media, slugTaken: false }).filter((rule) => MISSING_RULES.includes(rule))
    if (failed.length > 0) rows.push({ ...post, failed })
  }
  return rows
}

/** Runs one panel query; a failure is logged and shown as an error line instead of breaking the dashboard. */
async function safe<T>(req: PayloadRequest, panel: string, run: () => Promise<T[]>): Promise<T[] | null> {
  try {
    return await run()
  } catch (err) {
    req.payload.logger.error({ err, msg: `dashboard: ${panel} query failed` })
    return null
  }
}

const sectionStyle = { marginBottom: 'calc(var(--base) * 2)' } as const
const listStyle = { margin: 0, paddingLeft: 'calc(var(--base) * 1.25)' } as const
const metaStyle = { color: 'var(--theme-elevation-500)', marginLeft: 'calc(var(--base) / 2)' } as const

function Panel({
  title,
  rows,
  empty,
  children,
}: {
  title: string
  rows: unknown[] | null
  empty: string
  children: ReactNode
}) {
  return (
    <section style={sectionStyle}>
      <h2>{title}</h2>
      {rows === null ? <p>Could not load this panel. See the server log.</p> : rows.length === 0 ? <p>{empty}</p> : children}
    </section>
  )
}

export async function Dashboard(props: AdminViewServerProps) {
  const req = props.initPageResult.req
  const adminRoute = req.payload.config.routes.admin
  const postsBase = `${adminRoute}/collections/posts`

  if (!isEditorRequest(req)) {
    return (
      <Gutter>
        <h1>Dashboard</h1>
        <p>Sign in as the Editor to see the dashboard.</p>
      </Gutter>
    )
  }

  const [drafts, scheduled, published, missing] = await Promise.all([
    safe(req, 'drafts', () => findDrafts(req)),
    safe(req, 'scheduled', () => findScheduledThisWeek(req)),
    safe(req, 'published', () => findRecentlyPublished(req)),
    safe(req, 'missing', () => findMissingAltOrExcerpt(req)),
  ])

  return (
    <Gutter className="hsb-dashboard">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--base)' }}>
        <h1>Dashboard</h1>
        <Link className="btn btn--style-primary btn--size-medium" href={`${postsBase}/create`}>
          New article
        </Link>
      </div>

      <Panel title="Drafts in progress" rows={drafts} empty="No drafts in progress.">
        <ul style={listStyle}>
          {drafts?.map((post) => (
            <li key={String(post.id)}>
              <Link href={`${postsBase}/${post.id}`}>{titleOf(post)}</Link>
              <span style={metaStyle}>updated {formatDate(post.updatedAt)}</span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Scheduled this week" rows={scheduled} empty="Nothing scheduled from Monday to Sunday of this week.">
        <ul style={listStyle}>
          {scheduled?.map((row) => (
            <li key={row.id}>
              <Link href={`${postsBase}/${row.id}`}>{row.title}</Link>
              <span style={metaStyle}>publishes {formatDate(row.at)}</span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Recently published" rows={published} empty="No published articles yet.">
        <ul style={listStyle}>
          {published?.map((post) => (
            <li key={String(post.id)}>
              <Link href={`${postsBase}/${post.id}`}>{titleOf(post)}</Link>
              <span style={metaStyle}>published {formatDate(post.publishedAt)}</span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        title="Missing alt text or excerpt"
        rows={missing}
        empty={`All of the latest ${MISSING_SCAN} articles have alt text and an excerpt.`}
      >
        <p style={{ color: 'var(--theme-elevation-500)' }}>Checked over the latest {MISSING_SCAN} articles.</p>
        <ul style={listStyle}>
          {missing?.map((post) => (
            <li key={String(post.id)}>
              <Link href={`${postsBase}/${post.id}`}>{titleOf(post)}</Link>
              <span style={metaStyle}>
                {post._status === 'published' ? 'published' : 'draft'}, missing{' '}
                {post.failed.map((rule) => RULE_LABELS[rule] ?? rule).join(', ')}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </Gutter>
  )
}

export default Dashboard
