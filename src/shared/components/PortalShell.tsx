import type { ReactNode } from 'react'
import { Panel } from '@/shared/ui/Panel'

interface PortalShellProps {
  title: string
  description: string
  children?: ReactNode
}

export function PortalShell({ title, description, children }: PortalShellProps) {
  return (
    <Panel className="motion-enter relative overflow-hidden p-6 sm:p-8 lg:p-10">
      <div aria-hidden="true" className="absolute left-0 top-0 h-1 w-24 bg-accent" />
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Tarang</p>
      <h1 className="mt-3 text-3xl font-bold tracking-[-0.025em] text-text-primary sm:text-4xl">{title}</h1>
      <p className="mt-4 max-w-3xl leading-7 text-text-secondary">{description}</p>
      {children}
    </Panel>
  )
}
