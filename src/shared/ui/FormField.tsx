import type { ReactNode } from 'react'

interface FormFieldProps {
  htmlFor: string
  label: string
  optional?: boolean
  hint?: string
  error?: string | null
  children: ReactNode
}

export function FormField({ htmlFor, label, optional, hint, error, children }: FormFieldProps) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="text-sm font-semibold text-text-primary">{label}</label>
        {optional && <span className="text-xs text-text-secondary">Optional</span>}
      </div>
      <div className="mt-2">{children}</div>
      {error ? <p id={`${htmlFor}-error`} role="alert" className="mt-2 text-sm text-error">{error}</p> : hint ? <p id={`${htmlFor}-hint`} className="mt-2 text-xs leading-5 text-text-secondary">{hint}</p> : null}
    </div>
  )
}
