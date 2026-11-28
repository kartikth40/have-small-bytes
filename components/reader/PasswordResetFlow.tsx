'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { toast, type ToastPosition } from 'react-toastify'

import formStyles from '@/styles/ui/pages/form.module.scss'
import profileStyles from '@/styles/ui/pages/profile.module.scss'

import { Field, FormMessage } from './Field'
import { sendJson, type FieldErrors } from './formUtils'
import { useFocusFirstError } from './useFocusFirstError'

type Props = {
  /** `auth`: forgot-password page inside the auth card. `profile`: password section of the profile settings. */
  variant: 'auth' | 'profile'
  doneHref: string
  doneLabel: string
}

/**
 * Two-step reset on the OTP API: step 1 posts the email to /api/forgot, step 2 posts email, OTP and
 * the new password to /api/reset. The code expires in 15 minutes.
 */
export function PasswordResetFlow({ variant, doneHref, doneLabel }: Props) {
  const formRef = useRef<HTMLFormElement>(null)
  const [email, setEmail] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [done, setDone] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<string>()
  const [errors, setErrors] = useState<FieldErrors>({})

  useFocusFirstError(formRef, errors, message)

  // Move focus to the code field when step 2 opens (no state is set here).
  useEffect(() => {
    if (otpSent) formRef.current?.querySelector<HTMLInputElement>('input[name="otp"]')?.focus()
  }, [otpSent])

  const isAuth = variant === 'auth'
  const position: ToastPosition = isAuth ? 'bottom-right' : 'bottom-left'

  async function sendOtp() {
    if (pending || otpSent) return
    const value = email.trim()
    setMessage(undefined)
    if (!value) {
      setErrors({ email: 'Enter your email.' })
      return
    }
    setErrors({})
    setPending(true)
    const sendId = toast.loading('sending OTP...', { position })
    const result = await sendJson('/api/forgot', 'POST', { email: value })
    if (result.ok) {
      toast.update(sendId, { render: '✅ OTP has been sent.', type: 'default', isLoading: false, autoClose: 3000, position })
      setOtpSent(true)
    } else {
      const text = result.message ?? Object.values(result.fieldErrors)[0] ?? 'Error Ocurred! Please try again later...'
      toast.update(sendId, { render: text, type: 'error', isLoading: false, autoClose: 5000, position })
      setErrors(result.fieldErrors)
      setMessage(result.message)
    }
    setPending(false)
  }

  async function resetPassword(form: FormData) {
    if (pending || !otpSent) return
    const otp = String(form.get('otp') ?? '').trim()
    const newPassword = String(form.get('newPassword') ?? '')
    const confirm = form.get('confirmPassword')

    const missing: FieldErrors = {}
    if (!otp) missing.otp = 'Enter the 6-digit code.'
    if (!newPassword) missing.newPassword = 'Enter a new password.'
    if (!isAuth && newPassword && String(confirm ?? '') !== newPassword) {
      missing.confirmPassword = 'password and confirm password fields should match!'
    }
    setMessage(undefined)
    if (Object.keys(missing).length > 0) {
      setErrors(missing)
      return
    }

    setErrors({})
    setPending(true)
    const resetId = toast.loading(isAuth ? 'checking OTP...' : 'resetting password...', { position })
    const result = await sendJson('/api/reset', 'POST', { email: email.trim(), otp, newPassword })
    if (result.ok) {
      toast.update(resetId, { render: '✅ Password reset successfully!', type: 'default', isLoading: false, autoClose: 3000, position })
      setDone(true)
    } else {
      const text = result.message ?? Object.values(result.fieldErrors)[0] ?? 'Error Ocurred! Please try again later...'
      toast.update(resetId, { render: text, type: 'error', isLoading: false, autoClose: 5000, position })
      setErrors(result.fieldErrors)
      setMessage(result.message)
    }
    setPending(false)
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!otpSent) void sendOtp()
    else void resetPassword(new FormData(event.currentTarget))
  }

  function changeEmailAddress() {
    setOtpSent(false)
    setErrors({})
    setMessage(undefined)
  }

  const doneBody = (
    <>
      <FormMessage tone="success" message="Your password has been changed." />
      <Link href={doneHref} className={`btn ${isAuth ? 'btn--primary btn--block' : 'btn--secondary'}`}>
        {doneLabel}
      </Link>
    </>
  )

  if (done) {
    return isAuth ? (
      <div className="stack-4">{doneBody}</div>
    ) : (
      <section className={`card card--flush card--static ${profileStyles.section}`}>
        <div className={profileStyles.sectionHeader}>
          <h2 className={profileStyles.sectionTitle}>Password changed</h2>
        </div>
        <div className={profileStyles.sectionBody}>{doneBody}</div>
      </section>
    )
  }

  const steps = (
    <ol className={formStyles.steps} aria-label="Steps">
      <li className={formStyles.step} aria-current={otpSent ? undefined : 'step'}>
        <span className={formStyles.stepNum} aria-hidden="true">
          1
        </span>
        Request code
      </li>
      <li className={formStyles.step} aria-current={otpSent ? 'step' : undefined}>
        <span className={formStyles.stepNum} aria-hidden="true">
          2
        </span>
        New password
      </li>
    </ol>
  )

  const fields = (
    <>
      <FormMessage message={message} />
      <Field
        name="email"
        label="Email"
        type="email"
        placeholder="you@example.com"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        readOnly={otpSent}
        required
        error={errors.email}
      />
      {otpSent ? (
        <>
          <Field
            name="otp"
            label="Code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            error={errors.otp}
            hint="Enter the 6-digit code we emailed you. It expires in 15 minutes."
          />
          <Field
            name="newPassword"
            label="New password"
            type="password"
            autoComplete="new-password"
            required
            error={errors.newPassword}
            hint="8 to 72 characters."
          />
          {isAuth ? null : (
            <Field
              name="confirmPassword"
              label="Confirm password"
              type="password"
              autoComplete="new-password"
              required
              error={errors.confirmPassword}
            />
          )}
        </>
      ) : null}
    </>
  )

  const submitLabel = otpSent ? 'Reset password' : 'Send code'
  const changeEmail = otpSent ? (
    <button type="button" className="btn btn--ghost" onClick={changeEmailAddress} disabled={pending}>
      Use a different email
    </button>
  ) : null

  if (isAuth) {
    return (
      <>
        {steps}
        <form ref={formRef} onSubmit={onSubmit} noValidate className="stack-4">
          {fields}
          <button type="submit" className="btn btn--primary btn--block" disabled={pending} aria-disabled={pending}>
            {pending ? 'Please wait…' : submitLabel}
          </button>
          {changeEmail}
        </form>
        <div className="stack-2" style={{ marginTop: 24, textAlign: 'center', fontSize: 'var(--text-sm)' }}>
          <Link href="/auth/signin">Back to sign in</Link>
        </div>
      </>
    )
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className={`card card--flush card--static ${profileStyles.section}`}>
      <div className={profileStyles.sectionHeader}>
        <h2 className={profileStyles.sectionTitle}>Reset password</h2>
        <p className={profileStyles.sectionDesc}>We email you a one-time code that expires in 15 minutes.</p>
      </div>
      <div className={`${profileStyles.sectionBody} stack-4`}>
        {steps}
        {fields}
      </div>
      <div className={profileStyles.sectionFooter}>
        {changeEmail}
        <button type="submit" className="btn btn--primary" disabled={pending} aria-disabled={pending}>
          {pending ? 'Please wait…' : submitLabel}
        </button>
      </div>
    </form>
  )
}
