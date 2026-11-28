'use client'

import { useState, type InputHTMLAttributes } from 'react'

import styles from '@/styles/ui/pages/form.module.scss'

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'name'> & {
  name: string
  label: string
  error?: string
  hint?: string
}

/**
 * Labelled input with an associated hint and error message (`aria-describedby`, `aria-invalid`).
 * Password fields get a show/hide toggle.
 */
export function Field({ name, label, error, hint, type = 'text', ...input }: FieldProps) {
  const id = `field-${name}`
  const [shown, setShown] = useState(false)
  const isPassword = type === 'password'
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined
  const control = (
    <input
      {...input}
      id={id}
      name={name}
      type={isPassword && shown ? 'text' : type}
      className="input"
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy}
      {...(isPassword ? { autoCapitalize: 'none', spellCheck: false } : {})}
    />
  )

  return (
    <div className="field">
      <label htmlFor={id} className="label">
        {label}
      </label>
      {isPassword ? (
        <div className={styles.passwordWrap}>
          {control}
          <button
            type="button"
            className={styles.toggle}
            onClick={() => setShown((value) => !value)}
            aria-pressed={shown}
            aria-label={`Show ${label.toLowerCase()}`}
          >
            {shown ? 'Hide' : 'Show'}
          </button>
        </div>
      ) : (
        control
      )}
      {hint ? (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="error">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** Form-level message. Errors are focusable (see useFocusFirstError); the toast announces them. */
export function FormMessage({ message, tone = 'error' }: { message?: string; tone?: 'error' | 'success' }) {
  if (!message) return null
  return (
    <p
      className={`alert ${tone === 'error' ? 'alert--error' : 'alert--success'}`}
      role={tone === 'success' ? 'status' : 'alert'}
      tabIndex={tone === 'error' ? -1 : undefined}
      data-form-message={tone}
    >
      {message}
    </p>
  )
}
