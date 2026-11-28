'use client'

import { ToastContainer } from 'react-toastify'

/**
 * Site-wide toast host. Colours come from the design tokens (styles/ui/toast.scss), so the toasts
 * follow `<html data-theme>` through CSS and the container itself always uses the base theme.
 */
export function ClientToastContainer() {
  return (
    <div>
      <ToastContainer
        position="bottom-right"
        autoClose={5000}
        closeButton={true}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick
        rtl={false}
        draggable
        pauseOnHover
        theme="light"
      />
    </div>
  )
}
