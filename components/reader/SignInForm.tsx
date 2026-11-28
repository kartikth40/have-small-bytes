'use client'

import { signIn } from 'next-auth/react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { toast } from 'react-toastify'

import styles from '@/styles/ui/pages/auth.module.scss'

import { Field, FormMessage } from './Field'
import type { FieldErrors } from './formUtils'
import { useFocusFirstError } from './useFocusFirstError'
import { track } from '@/lib/analytics'

function signInMessage(error: string): string {
  if (error === 'account temporarily locked') return 'This account is temporarily locked. Please try again later.'
  if (error === 'too many requests') return 'Too many attempts. Please try again in a few minutes.'
  return 'Wrong Email or Password!...'
}

export function SignInForm({ callbackUrl, created = false }: { callbackUrl: string; created?: boolean }) {
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<string>()
  const [errors, setErrors] = useState<FieldErrors>({})

  useFocusFirstError(formRef, errors, message)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')

    const missing: FieldErrors = {}
    if (!email) missing.email = 'Enter your email.'
    if (!password) missing.password = 'Enter your password.'
    setMessage(undefined)
    if (Object.keys(missing).length > 0) {
      setErrors(missing)
      return
    }

    setErrors({})
    setPending(true)
    const loginId = toast.loading('Checking your credentials...')
    try {
      const result = await signIn('credentials', { email, password, redirect: false })
      if (result?.ok && !result.error) {
        track({ name: 'login', params: { method: 'email' } })
        toast.update(loginId, { render: '🦄 Logged In!', type: 'default', isLoading: false, autoClose: 3000 })
        router.push(callbackUrl)
        router.refresh()
        return
      }
      const text = signInMessage(result?.error ?? '')
      toast.update(loginId, { render: text, type: 'error', isLoading: false, autoClose: 3000 })
      setMessage(text)
    } catch {
      const text = 'Sign-in is not available right now. Please try again in a few minutes.'
      toast.update(loginId, { render: text, type: 'error', isLoading: false, autoClose: 5000 })
      setMessage(text)
    }
    setErrors({})
    setPending(false)
  }

  return (
    <>
      <form ref={formRef} onSubmit={onSubmit} noValidate className="stack-4">
        {created ? <FormMessage tone="success" message="Your account was created. Sign in to continue." /> : null}
        <FormMessage message={message} />
        <Field name="email" label="Email" type="email" placeholder="you@example.com" autoComplete="email" required error={errors.email} />
        <Field
          name="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          error={errors.password}
        />
        <button type="submit" className="btn btn--primary btn--block" disabled={pending} aria-disabled={pending}>
          {pending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <div className={styles.links}>
        <p>
          <Link href="/auth/forgot">Forgot password?</Link>
        </p>
        <p>
          No account? <Link href={`/auth/signup?callbackUrl=${encodeURIComponent(callbackUrl)}`}>Create one</Link>
        </p>
      </div>
    </>
  )
}
