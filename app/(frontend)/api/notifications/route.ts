import { handle } from '@/server/http'
import {
  deleteNotification,
  listNotifications,
  markNotificationsRead,
} from '@/server/reader/notifications'
import { getReaderSession } from '@/server/reader/session'
import {
  notificationsDeleteSchema,
  notificationsListSchema,
  notificationsMarkReadSchema,
} from '@/server/schemas'

function readerIdOf(session: { readerId: number | string } | null): number | string {
  // `requireSession` guarantees a session; this only narrows the type.
  if (!session) throw new Error('session missing')
  return session.readerId
}

/** GET /api/notifications?page=n: own notifications, newest first. */
export const GET = handle(
  { feature: 'notifications', requireSession: true, getSession: getReaderSession, schema: notificationsListSchema },
  async ({ session, input }) => ({ body: await listNotifications(readerIdOf(session), input.page ?? 1) }),
)

/** PATCH /api/notifications: `{ ids }` or `{ all: true }`. */
export const PATCH = handle(
  { feature: 'notifications', requireSession: true, getSession: getReaderSession, schema: notificationsMarkReadSchema },
  async ({ session, input }) => {
    const target = input.ids !== undefined ? { ids: input.ids } : { all: true as const }
    return { body: { updated: await markNotificationsRead(readerIdOf(session), target) } }
  },
)

/** DELETE /api/notifications: `{ id }`, own notification only. */
export const DELETE = handle(
  { feature: 'notifications', requireSession: true, getSession: getReaderSession, schema: notificationsDeleteSchema },
  async ({ session, input }) => {
    await deleteNotification(readerIdOf(session), input.id)
    return { status: 204 }
  },
)
