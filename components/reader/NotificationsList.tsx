'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

import styles from '@/styles/ui/pages/profile.module.scss'

import { FormMessage } from './Field'
import { avatarSrc, initialOf, relativeDate, sendJson } from './formUtils'

type NotificationView = {
  id: string
  type: 'like' | 'comment' | 'reply'
  read: boolean
  createdAt: string
  actor: { displayName: string; avatarId: string | null } | null
  postTitle: string | null
  deepLink: string | null
}

type NotificationPage = {
  items: NotificationView[]
  page: number
  totalPages: number
  totalDocs: number
  unreadCount: number
}

const VERBS: Record<NotificationView['type'], string> = {
  like: 'liked',
  comment: 'commented on',
  reply: 'replied to your comment on',
}

/** Tells the side menu (and anything else listening) the current unread count. */
export const UNREAD_EVENT = 'hsb:unread'

function CheckIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5" />
    </svg>
  )
}

export function NotificationsList() {
  const [page, setPage] = useState(1)
  const [data, setData] = useState<NotificationPage>()
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()

  const load = useCallback(async (target: number) => {
    setLoading(true)
    const result = await sendJson<NotificationPage>(`/api/notifications?page=${target}`, 'GET')
    if (result.ok && result.data) {
      setData(result.data)
      setMessage(undefined)
      window.dispatchEvent(new CustomEvent(UNREAD_EVENT, { detail: result.data.unreadCount }))
    } else {
      setMessage(result.message)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    // Fetching from an effect is the intended "synchronise with an external system" case;
    // state is only set after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(page)
  }, [load, page])

  async function run(action: () => Promise<{ ok: boolean; message?: string }>) {
    if (busy) return
    setBusy(true)
    const result = await action()
    if (!result.ok) setMessage(result.message)
    else await load(page)
    setBusy(false)
  }

  const markAll = () => run(() => sendJson('/api/notifications', 'PATCH', { all: true }))
  const markOne = (id: string) => run(() => sendJson('/api/notifications', 'PATCH', { ids: [Number(id)] }))
  const remove = (id: string) => run(() => sendJson('/api/notifications', 'DELETE', { id: Number(id) }))
  // Following a notification marks it read; navigation is not delayed.
  const markOneOnOpen = (item: NotificationView) => {
    if (!item.read) void sendJson('/api/notifications', 'PATCH', { ids: [Number(item.id)] })
  }

  const items = data?.items ?? []
  const totalPages = data?.totalPages ?? 1
  const unreadCount = data?.unreadCount ?? 0

  return (
    <section className={`card card--flush card--static ${styles.section}`} aria-label="Notifications">
      <div className={styles.toolbar}>
        <p role="status" className={styles.toolbarText}>
          {data ? (unreadCount === 0 ? 'No unread notifications' : `${unreadCount} unread`) : ''}
        </p>
        <button type="button" className="btn btn--secondary btn--sm" onClick={markAll} disabled={busy || !data || unreadCount === 0}>
          Mark all as read
        </button>
      </div>
      {message ? (
        <div className={styles.sectionBody}>
          <FormMessage message={message} />
        </div>
      ) : null}
      {!data && loading ? (
        <div role="status">
          <span className="visually-hidden">Loading notifications…</span>
          <div className={`skeleton ${styles.skeletonRow}`} />
          <div className={`skeleton ${styles.skeletonRow}`} />
          <div className={`skeleton ${styles.skeletonRow}`} />
        </div>
      ) : items.length === 0 ? (
        <div className={styles.emptyWrap}>
          <div className="empty">
            <p>
              <strong>You&rsquo;re all caught up</strong>
            </p>
            <p className="muted">Likes, comments and replies show up here.</p>
          </div>
        </div>
      ) : (
        <ul className={styles.list}>
          {items.map((item) => {
            const who = item.actor?.displayName ?? 'Someone'
            const title = item.postTitle ?? 'a post'
            const src = avatarSrc(item.actor?.avatarId)
            const content = (
              <>
                <span className={styles.dot} aria-hidden="true" />
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element -- local fixed avatar, no optimizer
                  <img src={src} alt="" width={24} height={24} className="avatar" />
                ) : (
                  <span className={`avatar ${styles.avatarFallback}`} aria-hidden="true">
                    {initialOf(who)}
                  </span>
                )}
                <span className={styles.rowText}>
                  <strong>{who}</strong> {VERBS[item.type]} <em>{title}</em>
                  {item.read ? null : <span className="visually-hidden"> (unread)</span>}
                </span>
              </>
            )
            return (
              <li key={item.id} className={`${styles.row} ${item.read ? '' : styles.unread}`}>
                {item.deepLink ? (
                  <Link href={item.deepLink} className={styles.rowMain} onClick={() => markOneOnOpen(item)}>
                    {content}
                  </Link>
                ) : (
                  <div className={styles.rowMain}>{content}</div>
                )}
                <time
                  dateTime={item.createdAt}
                  className={styles.time}
                  title={new Date(item.createdAt).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })}
                >
                  {relativeDate(item.createdAt)}
                </time>
                <div className={styles.rowActions}>
                  {item.read ? null : (
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => markOne(item.id)}
                      disabled={busy}
                      aria-label={`Mark as read: ${who} ${VERBS[item.type]} ${title}`}
                      title="Mark as read"
                    >
                      <CheckIcon />
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => remove(item.id)}
                    disabled={busy}
                    aria-label={`Delete notification: ${who} ${VERBS[item.type]} ${title}`}
                    title="Delete"
                  >
                    <TrashIcon />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {totalPages > 1 ? (
        <div className={styles.pager}>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => setPage(page - 1)} disabled={loading || page <= 1}>
            Previous
          </button>
          <span>
            Page {page} of {totalPages}
          </span>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => setPage(page + 1)} disabled={loading || page >= totalPages}>
            Next
          </button>
        </div>
      ) : null}
    </section>
  )
}
