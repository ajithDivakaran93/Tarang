import type { ReactNode } from 'react'

export function PublicSectionHeading({
  eyebrow,
  title,
  description,
  inverse = false,
  action,
}: {
  eyebrow: string
  title: string
  description?: string
  inverse?: boolean
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
      <div className="max-w-3xl">
        <p className={`text-xs font-bold uppercase tracking-[0.24em] ${inverse ? 'text-festival-cyan' : 'text-action'}`}>{eyebrow}</p>
        <h2 className={`mt-3 text-3xl font-bold leading-[1.05] tracking-[-0.035em] sm:text-4xl lg:text-5xl ${inverse ? 'text-white' : 'text-text-primary'}`}>{title}</h2>
        {description && <p className={`mt-4 max-w-2xl text-base leading-7 ${inverse ? 'text-white/70' : 'text-text-secondary'}`}>{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
