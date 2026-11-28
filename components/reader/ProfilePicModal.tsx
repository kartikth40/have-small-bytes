'use client'

import { useRef, useState, type SyntheticEvent } from 'react'

import styles from '@/styles/ui/pages/profile.module.scss'

import { LAST_RESORT_AVATAR, swapToFallback } from '@/lib/placeholders'

import { AVATAR_IDS, avatarSrc } from './formUtils'

type Props = {
  /** Currently chosen avatar id (saved or pending). */
  value: string
  onChange: (avatarId: string) => void
  /** Accessible name of the picture, e.g. the display name. */
  alt: string
  disabled?: boolean
}

/**
 * Avatar picker over the 12 local avatars. A native <dialog> opened with showModal()
 * gives focus trapping, Escape to close and focus return to the opener. OK keeps the choice,
 * Cancel / Escape / a click on the backdrop discards it.
 */
export function ProfilePicModal({ value, onChange, alt, disabled = false }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(value)
  const src = avatarSrc(value, alt)

  function open() {
    setDraft(value)
    dialogRef.current?.showModal()
  }

  function close() {
    dialogRef.current?.close()
  }

  function onBackdropClick(event: SyntheticEvent<HTMLDialogElement>) {
    // A click on the dialog element itself (not on its children) is a click on the backdrop.
    if (event.target === event.currentTarget) close()
  }

  return (
    <>
      <button
        type="button"
        id="profile-pic-open"
        className={styles.picOpener}
        onClick={open}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-label={`Change profile picture${alt ? ` for ${alt}` : ''}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- local fixed avatar, no optimizer */}
        <img src={src} alt="" width={64} height={64} onError={swapToFallback(LAST_RESORT_AVATAR)} />
      </button>
      <dialog ref={dialogRef} className={styles.picDialog} aria-labelledby="profile-pic-title" onClick={onBackdropClick}>
        <fieldset className={styles.picFieldset}>
          <legend id="profile-pic-title" className={styles.picLegend}>
            Choose your profile picture
          </legend>
          <div className={styles.picGrid}>
            {AVATAR_IDS.map((id, index) => (
              <div key={id} className={styles.picOption}>
                <input
                  type="radio"
                  id={`pic-${id}`}
                  name="profile-pic"
                  value={id}
                  checked={draft === id}
                  onChange={() => setDraft(id)}
                />
                <label htmlFor={`pic-${id}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- local fixed avatar */}
                  <img src={`/avatars/${id}.svg`} alt={`Avatar ${index + 1}`} width={48} height={48} />
                </label>
              </div>
            ))}
          </div>
        </fieldset>
        <div className={styles.picActions}>
          <button type="button" className="btn btn--secondary btn--sm" onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => {
              onChange(draft)
              close()
            }}
          >
            OK
          </button>
        </div>
      </dialog>
    </>
  )
}
