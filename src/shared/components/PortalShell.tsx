import type { ReactNode } from 'react'

interface PortalShellProps {
  title: string
  description: string
  children?: ReactNode
}

export function PortalShell({ title, description, children }: PortalShellProps) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
      <p className="text-sm font-semibold uppercase tracking-widest text-brand-600">Foundation shell</p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight">{title}</h1>
      <p className="mt-3 max-w-3xl text-slate-600">{description}</p>
      {children}
    </section>
  )
}
