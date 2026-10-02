import type { ReactNode } from 'react'

type AlertTone = 'error' | 'info' | 'success'

const tones: Record<AlertTone, string> = {
  error: 'border-error/20 bg-error/7 text-error',
  info: 'border-info/20 bg-info/7 text-info',
  success: 'border-success/20 bg-success/7 text-success',
}

export function Alert({ children, tone = 'info' }: { children: ReactNode; tone?: AlertTone }) {
  return <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm leading-6 ${tones[tone]}`}>{children}</div>
}
