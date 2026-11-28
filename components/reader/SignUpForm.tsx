'use client'

import { signIn } from 'next-auth/react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { toast } from 'react-toastify'

import styles from '@/styles/ui/pages/auth.module.scss'

import { Field, FormMessage } from './Field'
import { randomAvatarId, sendJson, type FieldErrors } from './formUtils'
import { useFocusFirstError } from './useFocusFirstError'
import { usernameStatusText, useUsernameCheck } from './useUsernameCheck'
import { track } from '@/lib/analytics'

export function SignUpForm({ callbackUrl }: { callbackUrl: string }) {
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<string>()
  const [errors, setErrors] = useState<FieldErrors>({})
  const [username, setUsername] = useState('')
  const nameStatus = useUsernameCheck(username)
  const nameText = usernameStatusText(nameStatus)

  useFocusFirstError(formRef, errors, message)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')
    const displayName = String(form.get('displayName') ?? '').trim()

    const missing: FieldErrors = {}
    if (!displayName) missing.displayName = 'Enter a username.'
    else if (nameText.error) missing.displayName = nameText.error
    if (!email) missing.email = 'Enter your email.'
    if (!password) missing.password = 'Enter a password.'
    setMessage(undefined)
    if (Object.keys(missing).length > 0) {
      setErrors(missing)
      return
    }

    setErrors({})
    setPending(true)
    const createId = toast.loading('Creating your account...')
    const result = await sendJson('/api/user', 'POST', { email, password, displayName, avatarId: randomAvatarId() })

    if (!result.ok) {
      // 409 with a field error: the username is taken. 409 without: the email is already registered.
      const hasFields = Object.keys(result.fieldErrors).length > 0
      const emailTaken = result.status === 409 && !hasFields
      const text = emailTaken ? 'Email already exists!' : (Object.values(result.fieldErrors)[0] ?? result.message ?? 'Error Ocurred! Please try again later...')
      toast.update(createId, { render: text, type: 'error', isLoading: false, autoClose: 5000 })
      if (emailTaken) {
        setErrors({ email: text })
      } else {
        setErrors(result.fieldErrors)
        setMessage(result.message)
      }
      setPending(false)
      return
    }

    track({ name: 'sign_up', params: { method: 'email' } })
    toast.update(createId, { render: '🎀 Account Created!', type: 'default', isLoading: false, autoClose: 3000 })
    // Log in to the new account, as before.
    const loginId = toast.loading('Logging you in, please wait...')
    try {
      const login = await signIn('credentials', { email, password, redirect: false })
      if (login?.ok && !login.error) {
        toast.update(loginId, { render: '🦄 Logged In!', type: 'default', isLoading: false, autoClose: 3000 })
        router.push(callbackUrl)
        router.refresh()
        return
      }
    } catch {
      // fall through to the sign-in page
    }
    toast.dismiss(loginId)
    router.push(`/auth/signin?created=1&callbackUrl=${encodeURIComponent(callbackUrl)}`)
  }

  return (
    <>
      <form ref={formRef} onSubmit={onSubmit} noValidate className="stack-4">
        <FormMessage message={message} />
        <Field
          name="displayName"
          label="Username"
          autoComplete="nickname"
          required
          value={username}
          onChange={(event) => {
            setUsername(event.target.value)
            if (errors.displayName) {
              setErrors((prev) => {
                const next = { ...prev }
                delete next.displayName
                return next
              })
            }
          }}
          error={errors.displayName ?? nameText.error}
          hint={nameText.hint ?? '2 to 50 characters. Must be unique. Shown next to your comments.'}
        />
        <Field name="email" label="Email" type="email" placeholder="you@example.com" autoComplete="email" required error={errors.email} />
        <Field
          name="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          error={errors.password}
          hint="8 to 72 characters."
        />
        <button type="submit" className="btn btn--primary btn--block" disabled={pending} aria-disabled={pending}>
          {pending ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <div className={styles.links}>
        <p>
          Already have an account? <Link href={`/auth/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`}>Sign in</Link>
        </p>
      </div>
    </>
  )
}
