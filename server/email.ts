/**
 * Email sending (design section 8). Server-only module. Never logs the address, the body or the
 * API key; only a hashed address prefix.
 */
import 'server-only'

import { createHash, randomUUID } from 'node:crypto'

import { config } from '@/lib/config'
import { log } from '@/lib/log'

/** `text` is always sent; `html` (optional) is the rich version of the same content. */
export type EmailMessage = { to: string; subject: string; text: string; html?: string }

export type SendEmailOptions = {
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

export class EmailError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EmailError'
  }
}

const RESEND_URL = 'https://api.resend.com/emails'
const DEFAULT_TIMEOUT_MS = 5000

/** First 8 hex characters of SHA-256 of the lowercased address, for log correlation only. */
export function hashedEmailPrefix(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0, 8)
}

export async function sendEmail(message: EmailMessage, options: SendEmailOptions = {}): Promise<void> {
  const tag = hashedEmailPrefix(message.to)

  if (config.emailTransport === 'console') {
    if (config.nodeEnv === 'production') {
      throw new EmailError('console email transport is not allowed in production')
    }
    // Local development only: the body is printed so the OTP can be read from the log.
    console.log(`[email:console] to#${tag} subject="${message.subject}"\n${message.text}`)
    return
  }

  const apiKey = config.resendApiKey
  const from = config.emailFrom
  if (!apiKey || !from) throw new EmailError('resend transport is not configured')

  const doFetch = options.fetchImpl ?? fetch
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  try {
    const response = await doFetch(RESEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        ...(message.html ? { html: message.html } : {}),
        // A unique id per message stops Gmail from folding repeated codes into one thread.
        headers: { 'X-Entity-Ref-ID': randomUUID() },
      }),
      signal: controller.signal,
    })
    if (!response.ok) {
      throw new EmailError(`resend responded with status ${response.status} for to#${tag}`)
    }
    // Success line with Resend's message id, to match against Resend → Emails. No address or body.
    let id = 'unknown'
    try {
      const body = (await response.json()) as { id?: unknown }
      if (typeof body.id === 'string') id = body.id
    } catch {
      // Body unreadable: the send still succeeded.
    }
    log.info('email', 'sent', { to: tag, resend_id: id })
  } catch (error) {
    if (error instanceof EmailError) throw error
    const reason = error instanceof Error && error.name === 'AbortError' ? 'timed out' : 'request failed'
    throw new EmailError(`resend ${reason} for to#${tag}`)
  } finally {
    clearTimeout(timer)
  }
}
