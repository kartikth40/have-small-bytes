'use client'

import { useDocumentInfo } from '@payloadcms/ui'
import { useState } from 'react'

import { failureMessage, postJson } from '../../lib/http/client'

/** Admin UI field: requests a signed Draft_Preview_Link and shows it with a copy action. */
export default function PreviewLinkButton() {
  const { id } = useDocumentInfo()
  const [url, setUrl] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (id === undefined || id === null) {
    return <p>Save the post once to create a preview link.</p>
  }

  async function generate() {
    setBusy(true)
    setMessage(null)
    const result = await postJson<{ url?: string }>('/api/preview-link', { postId: String(id) })
    setBusy(false)
    if (result.ok && typeof result.data?.url === 'string') {
      setUrl(result.data.url)
      setMessage('Link valid for 60 minutes.')
    } else {
      setUrl(null)
      setMessage(result.failure ? failureMessage(result.failure) : 'Could not create a preview link.')
    }
  }

  async function copy() {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      setMessage('Copied.')
    } catch {
      setMessage('Copy failed. Select the link and copy it manually.')
    }
  }

  return (
    <div>
      <button type="button" className="btn btn--style-secondary btn--size-small" onClick={generate} disabled={busy}>
        {busy ? 'Creating…' : 'Create preview link'}
      </button>
      {url && (
        <p>
          <input readOnly value={url} style={{ width: '100%' }} onFocus={(e) => e.currentTarget.select()} />
          <button type="button" className="btn btn--style-secondary btn--size-small" onClick={copy}>
            Copy link
          </button>
        </p>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  )
}
