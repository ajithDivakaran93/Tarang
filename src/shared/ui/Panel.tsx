import type { HTMLAttributes } from 'react'

export function Panel({ className = '', ...props }: HTMLAttributes<HTMLElement>) {
  return <section {...props} className={`rounded-panel border border-border bg-surface-elevated shadow-panel ${className}`} />
}
