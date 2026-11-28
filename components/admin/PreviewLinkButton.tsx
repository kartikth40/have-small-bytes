'use client'

import { useDocumentInfo } from '@payloadcms/ui'
import { useState } from 'react'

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
    try {
      const res = await fetch('/api/preview-link', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postId: String(id) }),
      })
      if (!res.ok) throw new Error(String(res.status))
      const data = (await res.json()) as { url: string }
      setUrl(data.url)
      setMessage('Link valid for 60 minutes.')
    } catch {
      setUrl(null)
      setMessage('Could not create a preview link.')
    } finally {
      setBusy(false)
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
