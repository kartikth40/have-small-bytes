'use client'

import { signOut } from 'next-auth/react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { toast } from 'react-toastify'

import styles from '@/styles/ui/pages/profile.module.scss'

import { FormMessage } from './Field'
import { sendJson } from './formUtils'

/** Danger zone with a two-step confirm: reveal the confirmation, tick the box, then delete. */
export function DeleteAccountForm() {
  const [pending, setPending] = useState(false)
  const [step, setStep] = useState<1 | 2>(1)
  const [confirmed, setConfirmed] = useState(false)
  const [message, setMessage] = useState<string>()
  const messageRef = useRef<HTMLDivElement>(null)
  const checkboxRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (step === 2) checkboxRef.current?.focus()
  }, [step])

  function cancel() {
    setStep(1)
    setConfirmed(false)
    setMessage(undefined)
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || step !== 2) return
    if (!confirmed) {
      setMessage('Tick the box to confirm that you want to delete your account.')
      return
    }
    setMessage(undefined)
    setPending(true)
    const deleteId = toast.loading('deleting account...')
    const result = await sendJson('/api/user', 'DELETE', {})
    if (result.ok) {
      toast.update(deleteId, { render: 'Account Deleted! Logging you out...', type: 'info', isLoading: false, autoClose: 5000 })
      await signOut({ callbackUrl: '/' })
      return
    }
    const text = result.message ?? 'Error Ocurred! Please try again later...'
    toast.update(deleteId, { render: text, type: 'error', isLoading: false, autoClose: 5000 })
    setMessage(text)
    setPending(false)
    messageRef.current?.querySelector<HTMLElement>('[data-form-message]')?.focus()
  }

  return (
    <form className={`card card--flush card--static ${styles.section} ${styles.danger}`} onSubmit={onSubmit} noValidate>
      <div className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle}>Danger zone</h2>
        <p className={styles.sectionDesc} id="delete-help">
          Deleting your account is permanent and cannot be undone. Your profile, likes, comments and notifications are
          deleted.
        </p>
      </div>
      {step === 2 ? (
        <div className={styles.sectionBody}>
          <div ref={messageRef}>
            <FormMessage message={message} />
          </div>
          <div className={styles.confirmBox}>
            <p>
              <strong>Are you sure?</strong> This removes your account and its data for good.
            </p>
            <label className="checkbox">
              <input
                ref={checkboxRef}
                id="delete"
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
                aria-describedby="delete-help"
              />
              I understand that my account and its data will be deleted permanently.
            </label>
          </div>
        </div>
      ) : null}
      <div className={styles.sectionFooter}>
        {step === 1 ? (
          <button type="button" className="btn btn--danger" onClick={() => setStep(2)}>
            Delete account…
          </button>
        ) : (
          <>
            <button type="button" className="btn btn--secondary" onClick={cancel} disabled={pending}>
              Cancel
            </button>
            <button type="submit" className="btn btn--danger" disabled={pending || !confirmed} aria-disabled={pending || !confirmed}>
              {pending ? 'Deleting…' : 'Yes, delete my account'}
            </button>
          </>
        )}
      </div>
    </form>
  )
}
