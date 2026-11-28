'use client'

import { useEffect, type RefObject } from 'react'

/**
 * After a failed submit, moves focus to the first invalid field (in DOM order), or to the
 * form-level error message when there is no field error. `errors` must be a new object per
 * submit so that repeated failures re-trigger the focus.
 */
export function useFocusFirstError(form: RefObject<HTMLFormElement | null>, errors: Record<string, string>, message?: string) {
  useEffect(() => {
    const element = form.current
    if (!element) return
    const invalid = element.querySelector<HTMLElement>('input[aria-invalid="true"], fieldset[data-invalid="true"] input')
    if (invalid) {
      invalid.focus()
      return
    }
    if (message) element.querySelector<HTMLElement>('[data-form-message="error"]')?.focus()
  }, [form, errors, message])
}
