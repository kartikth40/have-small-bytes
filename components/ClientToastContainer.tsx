'use client'

import { Slide, ToastContainer, type CloseButtonProps, type IconProps } from 'react-toastify'

/** Line icons (16 px, stroke = currentColor) in a tinted circle; colour comes from the toast type in CSS. */
function ToastIcon({ type }: IconProps) {
  const common = {
    width: 16,
    height: 16,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2.2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    focusable: false,
  }
  let path
  if (type === 'success') path = <path d="M5 12.5l4.5 4.5L19 7.5" />
  else if (type === 'error')
    path = (
      <>
        <path d="M7 7l10 10" />
        <path d="M17 7L7 17" />
      </>
    )
  else if (type === 'warning')
    path = (
      <>
        <path d="M12 7v6" />
        <path d="M12 17h.01" />
      </>
    )
  else
    path = (
      <>
        <path d="M12 11v6" />
        <path d="M12 7h.01" />
      </>
    )
  return (
    <span className="toast-icon">
      <svg {...common}>{path}</svg>
    </span>
  )
}

function ToastClose({ closeToast }: CloseButtonProps) {
  return (
    <button type="button" className="toast-close" aria-label="Dismiss notification" onClick={(e) => closeToast(e)}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" focusable="false">
        <path d="M6 6l12 12" />
        <path d="M18 6L6 18" />
      </svg>
    </button>
  )
}

/**
 * Site-wide toast host. Colours come from the design tokens (styles/ui/toast.scss), so the toasts
 * follow `<html data-theme>` through CSS and the container itself always uses the base theme.
 */
export function ClientToastContainer() {
  return (
    <ToastContainer
      position="bottom-right"
      autoClose={4000}
      transition={Slide}
      icon={ToastIcon}
      closeButton={ToastClose}
      hideProgressBar={false}
      newestOnTop
      closeOnClick={false}
      draggable="touch"
      pauseOnHover
      pauseOnFocusLoss
      limit={3}
      theme="light"
    />
  )
}
