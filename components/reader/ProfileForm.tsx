'use client'

import { useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { toast } from 'react-toastify'

import styles from '@/styles/ui/pages/profile.module.scss'

import { Field, FormMessage } from './Field'
import { ProfilePicModal } from './ProfilePicModal'
import { sendJson, type FieldErrors } from './formUtils'
import { useFocusFirstError } from './useFocusFirstError'
import { usernameStatusText, useUsernameCheck } from './useUsernameCheck'

type Saved = { displayName: string; avatarId: string }

export function ProfileForm({ displayName, avatarId }: { displayName: string; avatarId: string | null }) {
  const router = useRouter()
  const { update } = useSession()
  const formRef = useRef<HTMLFormElement>(null)
  const [saved, setSaved] = useState<Saved>({ displayName, avatarId: avatarId ?? '' })
  const [name, setName] = useState(displayName)
  const [avatar, setAvatar] = useState(avatarId ?? '')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<string>()
  const [errors, setErrors] = useState<FieldErrors>({})

  // The avatar picker has no inline error slot: its error is shown as the form message.
  const shownMessage = message ?? errors.avatarId
  useFocusFirstError(formRef, errors, shownMessage)

  // Live check against other Readers; the saved name is always fine.
  const nameText = usernameStatusText(useUsernameCheck(name, saved.displayName))
  const nameChanged = name !== saved.displayName
  const avatarChanged = avatar !== saved.avatarId && avatar !== ''
  const unchanged = !nameChanged && !avatarChanged

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || unchanged) return
    const trimmed = name.trim()
    setMessage(undefined)
    if (!trimmed) {
      setErrors({ displayName: 'Enter a username.' })
      return
    }
    if (nameChanged && nameText.error) {
      setErrors({ displayName: nameText.error })
      return
    }
    setErrors({})
    setPending(true)
    const updateId = toast.loading('updating profile...', { position: 'bottom-left' })
    const result = await sendJson<{ displayName?: string; avatarId?: string | null }>('/api/user', 'PATCH', {
      ...(nameChanged ? { displayName: trimmed } : {}),
      ...(avatarChanged ? { avatarId: avatar } : {}),
    })
    if (result.ok) {
      const next: Saved = {
        displayName: result.data?.displayName ?? trimmed,
        avatarId: result.data?.avatarId ?? (avatarChanged ? avatar : saved.avatarId),
      }
      setSaved(next)
      setName(next.displayName)
      setAvatar(next.avatarId)
      // Refresh the header avatar and name without signing in again.
      await update({ displayName: next.displayName, ...(next.avatarId ? { avatarId: next.avatarId } : {}) })
      router.refresh()
      toast.update(updateId, { render: 'Profile Updated!', type: 'success', isLoading: false, autoClose: 3000, position: 'bottom-left' })
    } else {
      const text = result.message ?? Object.values(result.fieldErrors)[0] ?? 'Error Ocurred! Please try again later...'
      toast.update(updateId, { render: text, type: 'error', isLoading: false, autoClose: 5000, position: 'bottom-left' })
      setErrors(result.fieldErrors)
      setMessage(result.message)
    }
    setPending(false)
  }

  function onReset(event: FormEvent<HTMLFormElement>) {
    // Controlled inputs: restore the saved values ourselves.
    event.preventDefault()
    setName(saved.displayName)
    setAvatar(saved.avatarId)
    setErrors({})
    setMessage(undefined)
  }

  return (
    <form
      ref={formRef}
      className={`card card--flush card--static ${styles.section}`}
      onSubmit={onSubmit}
      onReset={onReset}
      noValidate
    >
      <div className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle}>Public profile</h2>
        <p className={styles.sectionDesc}>Your name and picture appear next to your comments.</p>
      </div>
      <div className={styles.sectionBody}>
        <FormMessage message={shownMessage} />
        <div className="field">
          <label htmlFor="profile-pic-open" className="label">
            Profile picture
          </label>
          <div className={styles.avatarRow}>
            <ProfilePicModal value={avatar} onChange={setAvatar} alt={name} disabled={pending} />
            <p className="hint">{avatarChanged ? 'Save to apply the new picture.' : 'Pick one of 12 avatars.'}</p>
          </div>
        </div>
        <Field
          name="displayName"
          label="Username"
          placeholder="Enter username"
          autoComplete="nickname"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          error={errors.displayName ?? nameText.error}
          hint={nameText.hint ?? '2 to 50 characters. Must be unique.'}
        />
      </div>
      <div className={styles.sectionFooter}>
        <span className={styles.footerNote} role="status">
          {unchanged ? '' : 'Unsaved changes'}
        </span>
        <button type="reset" className="btn btn--secondary" disabled={unchanged || pending} aria-disabled={unchanged || pending}>
          Reset
        </button>
        <button type="submit" className="btn btn--primary" disabled={unchanged || pending} aria-disabled={unchanged || pending}>
          {pending ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  )
}
