'use client'

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

import styles from '@/styles/ui/pages/comments.module.scss'

export type CommentFormProps = {
  /** `comment`: top-level input, `reply`: reply input, `edit`: inline edit. */
  variant: 'comment' | 'reply' | 'edit'
  label: string
  submitLabel: string
  maxLength: number
  initialBody?: string
  autoFocus?: boolean
  /** Reader avatar shown beside the input (comment and reply variants). */
  avatar?: ReactNode
  /** When set and returning true, the submit is intercepted (signed-out readers). */
  onBlocked?: () => boolean
  onSubmit: (body: string) => Promise<string | null>
  onCancel?: () => void
}

/** Plain-text comment form. `onSubmit` resolves to an error message, or null on success. */
export function CommentForm({
  variant,
  label,
  submitLabel,
  maxLength,
  initialBody = '',
  autoFocus = false,
  avatar,
  onBlocked,
  onSubmit,
  onCancel,
}: CommentFormProps) {
  const fieldId = useId()
  const errorId = `${fieldId}-error`
  const ref = useRef<HTMLTextAreaElement>(null)
  const [body, setBody] = useState(initialBody)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Auto-grow: DOM-only, no state.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [body])

  async function submit() {
    if (busy) return
    if (onBlocked?.()) return
    const trimmed = body.trim()
    if (trimmed === '') {
      setError('Write something first.')
      return
    }
    if (trimmed.length > maxLength) {
      setError(`Comment longer than ${maxLength} characters.`)
      return
    }
    setBusy(true)
    setError(null)
    const failure = await onSubmit(trimmed)
    setBusy(false)
    if (failure) setError(failure)
    else if (initialBody === '') setBody('')
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      void submit()
    } else if (e.key === 'Escape' && onCancel) {
      e.preventDefault()
      onCancel()
    }
  }

  const nearLimit = body.length >= maxLength * 0.8
  const atLimit = body.length >= maxLength

  return (
    <div className={`${styles.composer} ${variant === 'comment' ? '' : styles.compact}`}>
      {variant !== 'edit' && avatar ? <div className={styles.composerAvatar}>{avatar}</div> : null}
      <div className={styles.composerMain}>
        <textarea
          ref={ref}
          id={fieldId}
          className="textarea"
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          rows={1}
          value={body}
          maxLength={maxLength}
          autoFocus={autoFocus}
          placeholder={variant === 'comment' ? 'Add a comment…' : variant === 'reply' ? 'Write a reply…' : undefined}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={onKeyDown}
        />
        {error ? (
          <p id={errorId} className="error" role="alert">
            {error}
          </p>
        ) : null}
        <div className={styles.formFooter}>
          {nearLimit ? (
            <span className={`${styles.counter} ${atLimit ? styles.counterLimit : ''}`} aria-live="polite">
              {body.length}/{maxLength}
            </span>
          ) : null}
          {onCancel ? (
            <button type="button" className="btn btn--ghost btn--sm" onClick={onCancel}>
              Cancel
            </button>
          ) : null}
          <button type="button" className="btn btn--primary btn--sm" disabled={busy} onClick={() => void submit()}>
            {busy ? 'Wait' : submitLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
