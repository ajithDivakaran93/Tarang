import { useContext, useEffect } from 'react'
import { Alert } from './Alert'
import { ToastContext, type ToastTone } from './toastContext'

/** Adapter for existing action-result state. Persistent warnings and field errors use Alert/FormField instead. */
export function ToastFeedback({ message, tone = 'info' }: { message: string | null | undefined; tone?: ToastTone }) {
  const notify = useContext(ToastContext)
  useEffect(() => {
    if (message) notify?.(tone, message)
  }, [message, notify, tone])
  // Standalone rendering (outside the app shell) still exposes the feedback.
  if (!notify && message) return <Alert tone={tone === 'warning' ? 'info' : tone}>{message}</Alert>
  return null
}
