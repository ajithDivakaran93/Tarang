import type { ReactNode } from 'react'

type StatusTone = 'success' | 'warning' | 'error' | 'info' | 'neutral'

const tones: Record<StatusTone, string> = {
  success: 'bg-success/10 text-success',
  warning: 'bg-accent/25 text-warning',
  error: 'bg-error/10 text-error',
  info: 'bg-info/10 text-info',
  neutral: 'bg-background text-text-secondary',
}

export function StatusBadge({ children, tone = 'neutral' }: { children: ReactNode; tone?: StatusTone }) {
  return <span className={`inline-flex min-h-7 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${tones[tone]}`}>{children}</span>
}
