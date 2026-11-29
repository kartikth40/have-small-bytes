/**
 * Account deletion (10.8, 10.9). Server-only module.
 *
 * One Payload transaction deletes, in order: notifications that involve the Reader (as recipient,
 * as actor, or that reference the Reader's comments or replies to them), the Reader's likes,
 * replies under the Reader's comments, the Reader's comments, and the Reader. Any failure rolls
 * everything back and the caller gets `HttpError(500, 'deletion failed')`.
 */
import 'server-only'

import config from '@payload-config'
import { getPayload, type PayloadRequest, type Where } from 'payload'

import { log } from '@/lib/log'
import { HttpError } from '@/server/http'

export const DELETION_FAILED_MESSAGE = 'deletion failed'

type DeleteResult = { errors?: unknown[] }

function assertNoErrors(result: DeleteResult): void {
  if (result.errors && result.errors.length > 0) throw new Error('a delete operation reported errors')
}

export async function deleteReaderAccount(readerId: number | string): Promise<void> {
  const payload = await getPayload({ config })

  const transactionID = await payload.db.beginTransaction()
  if (!transactionID) {
    log.error('account', 'deletion failed: no transaction', undefined, { reader: readerId })
    throw new HttpError(500, DELETION_FAILED_MESSAGE)
  }

  // One request object carries the transaction id and the system flag through every call.
  const req = { payload, transactionID, context: { system: true } } as unknown as PayloadRequest

  try {
    const own = await payload.find({
      collection: 'comments',
      where: { reader: { equals: readerId } },
      pagination: false,
      depth: 0,
      overrideAccess: true,
      req,
    })
    const ownIds = own.docs.map((doc) => doc.id)

    let replyIds: Array<number | string> = []
    if (ownIds.length > 0) {
      const replies = await payload.find({
        collection: 'comments',
        where: { parent: { in: ownIds } },
        pagination: false,
        depth: 0,
        overrideAccess: true,
        req,
      })
      replyIds = replies.docs.map((doc) => doc.id)
    }
    const commentIds = [...new Set([...ownIds, ...replyIds])]

    const notificationMatches: Where[] = [{ recipient: { equals: readerId } }, { actor: { equals: readerId } }]
    if (commentIds.length > 0) notificationMatches.push({ comment: { in: commentIds } })
    assertNoErrors(
      await payload.delete({ collection: 'notifications', where: { or: notificationMatches }, overrideAccess: true, req }),
    )

    assertNoErrors(
      await payload.delete({ collection: 'post-likes', where: { reader: { equals: readerId } }, overrideAccess: true, req }),
    )

    if (commentIds.length > 0) {
      assertNoErrors(
        await payload.delete({ collection: 'comments', where: { id: { in: commentIds } }, overrideAccess: true, req }),
      )
    }

    await payload.delete({ collection: 'readers', id: readerId, overrideAccess: true, req })

    await payload.db.commitTransaction(transactionID)
    log.info('account', 'reader deleted', { reader: readerId, comments: commentIds.length })
  } catch (error) {
    try {
      await payload.db.rollbackTransaction(transactionID)
    } catch (rollbackError) {
      log.error('account', 'rollback failed', rollbackError, { reader: readerId })
    }
    log.error('account', 'deletion failed', error, { reader: readerId })
    throw new HttpError(500, DELETION_FAILED_MESSAGE)
  }
}
