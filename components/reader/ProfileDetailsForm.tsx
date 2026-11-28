'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { toast } from 'react-toastify'

import { PROFILE_LIMITS, SOCIAL_PLATFORMS, type SocialKey } from '@/lib/readerProfile'
import styles from '@/styles/ui/pages/profile.module.scss'

import { Field, FormMessage } from './Field'
import { sendJson, type FieldErrors } from './formUtils'
import { useFocusFirstError } from './useFocusFirstError'

export type ProfileDetails = {
  bio: string
  location: string
  pronouns: string
  website: string
  showEmail: boolean
} & Record<SocialKey, string>

type Saved = {
  bio?: string | null
  location?: string | null
  pronouns?: string | null
  website?: string | null
  social?: Partial<Record<SocialKey, string>>
  showEmail?: boolean
}

function fromSaved(data: Saved): ProfileDetails {
  return {
    bio: data.bio ?? '',
    location: data.location ?? '',
    pronouns: data.pronouns ?? '',
    website: data.website ?? '',
    github: data.social?.github ?? '',
    x: data.social?.x ?? '',
    linkedin: data.social?.linkedin ?? '',
    bluesky: data.social?.bluesky ?? '',
    showEmail: data.showEmail === true,
  }
}

const same = (a: ProfileDetails, b: ProfileDetails) => (Object.keys(a) as (keyof ProfileDetails)[]).every((k) => a[k] === b[k])

/**
 * Bio, pronouns, location, website, social usernames and the "show my email" choice. Everything is
 * optional; an empty field is hidden on the profile card. The server normalises and validates
 * (lib/readerProfile.ts) and returns the stored values, which replace the form state.
 */
export function ProfileDetailsForm({ initial, email }: { initial: ProfileDetails; email: string }) {
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const [saved, setSaved] = useState<ProfileDetails>(initial)
  const [values, setValues] = useState<ProfileDetails>(initial)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<string>()
  const [errors, setErrors] = useState<FieldErrors>({})
  useFocusFirstError(formRef, errors, message)

  const unchanged = same(values, saved)
  const set = <K extends keyof ProfileDetails>(key: K, value: ProfileDetails[K]) => setValues((v) => ({ ...v, [key]: value }))

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || unchanged) return
    setMessage(undefined)
    setErrors({})
    setPending(true)
    const result = await sendJson<Saved>('/api/user', 'PATCH', {
      bio: values.bio,
      location: values.location,
      pronouns: values.pronouns,
      website: values.website,
      social: Object.fromEntries(SOCIAL_PLATFORMS.map((p) => [p.key, values[p.key]])),
      showEmail: values.showEmail,
    })
    setPending(false)
    if (result.ok && result.data) {
      const next = fromSaved(result.data)
      setSaved(next)
      setValues(next)
      router.refresh()
      toast.success('Profile details saved', { toastId: 'profile_details' })
      return
    }
    // `social.github` -> `github`, so each error lands under its own input.
    const fieldErrors: FieldErrors = {}
    for (const [field, reason] of Object.entries(result.fieldErrors)) fieldErrors[field.replace(/^social\./, '')] = reason
    setErrors(fieldErrors)
    setMessage(result.message)
    toast.error(result.message ?? Object.values(fieldErrors)[0] ?? 'Could not save. Please try again.', {
      toastId: 'profile_details_error',
    })
  }

  function onReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setValues(saved)
    setErrors({})
    setMessage(undefined)
  }

  const bioLeft = PROFILE_LIMITS.bio - values.bio.length

  return (
    <form
      ref={formRef}
      className={`card card--flush card--static ${styles.section}`}
      onSubmit={onSubmit}
      onReset={onReset}
      noValidate
    >
      <div className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle}>About you</h2>
        <p className={styles.sectionDesc}>
          Shown on your profile card when someone hovers over your name in the comments. All fields are optional.
        </p>
      </div>
      <div className={styles.sectionBody}>
        <FormMessage message={message} />

        <div className="field">
          <label htmlFor="field-bio" className="label">
            Bio
          </label>
          <textarea
            id="field-bio"
            name="bio"
            className="textarea"
            rows={3}
            maxLength={PROFILE_LIMITS.bio}
            placeholder="A line or two about you"
            value={values.bio}
            onChange={(e) => set('bio', e.target.value)}
            aria-invalid={errors.bio ? true : undefined}
            aria-describedby={`field-bio-hint${errors.bio ? ' field-bio-error' : ''}`}
          />
          <p id="field-bio-hint" className="hint" aria-live="polite">
            Plain text, up to {PROFILE_LIMITS.bioLines} lines. {bioLeft} characters left.
          </p>
          {errors.bio ? (
            <p id="field-bio-error" className="error">
              {errors.bio}
            </p>
          ) : null}
        </div>

        <div className={styles.fieldPair}>
          <Field
            name="pronouns"
            label="Pronouns"
            placeholder="she/her"
            maxLength={PROFILE_LIMITS.pronouns}
            value={values.pronouns}
            onChange={(e) => set('pronouns', e.target.value)}
            error={errors.pronouns}
          />
          <Field
            name="location"
            label="Location"
            placeholder="City, Country"
            autoComplete="address-level2"
            maxLength={PROFILE_LIMITS.location}
            value={values.location}
            onChange={(e) => set('location', e.target.value)}
            error={errors.location}
          />
        </div>

        <Field
          name="website"
          label="Website"
          type="url"
          inputMode="url"
          autoComplete="url"
          placeholder="https://example.com"
          maxLength={PROFILE_LIMITS.website}
          value={values.website}
          onChange={(e) => set('website', e.target.value)}
          error={errors.website}
          hint="https:// addresses only."
        />

        <fieldset className={`field ${styles.socialGroup}`}>
          <legend className="label">Social links</legend>
          <p className="hint">Enter your username; the link is built for you. You can also paste a profile URL.</p>
          {SOCIAL_PLATFORMS.map((platform) => {
            const id = `field-${platform.key}`
            const error = errors[platform.key]
            return (
              <div key={platform.key} className={styles.socialRow}>
                <label htmlFor={id} className={styles.socialLabel}>
                  {platform.label}
                </label>
                <div className={styles.prefixInput}>
                  <span className={styles.prefix} aria-hidden="true">
                    {platform.prefix}
                  </span>
                  <input
                    id={id}
                    name={platform.key}
                    className="input"
                    placeholder={platform.placeholder}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={300}
                    value={values[platform.key]}
                    onChange={(e) => set(platform.key, e.target.value)}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${id}-error` : undefined}
                  />
                </div>
                {error ? (
                  <p id={`${id}-error`} className={`error ${styles.socialError}`}>
                    {error}
                  </p>
                ) : null}
              </div>
            )
          })}
        </fieldset>

        <div className="field">
          <label className="checkbox">
            <input type="checkbox" checked={values.showEmail} onChange={(e) => set('showEmail', e.target.checked)} />
            Show my email on my profile card
          </label>
          <p className="hint">
            {email ? (
              <>
                Anyone reading the comments will see <strong>{email}</strong>. Leave this off to keep it private.
              </>
            ) : (
              'Leave this off to keep your email private.'
            )}
          </p>
        </div>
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

