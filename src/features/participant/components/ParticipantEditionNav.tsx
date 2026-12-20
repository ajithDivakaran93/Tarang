import { Link } from 'react-router-dom'

type Section = 'dashboard' | 'explore' | 'registrations' | 'fees'

export function ParticipantEditionNav({ editionId, current, registrationCount, feeCount }: { editionId: string; current: Section; registrationCount?: number; feeCount?: number }) {
  const encoded = encodeURIComponent(editionId)
  const links: { section: Section; label: string; accessibleLabel: string; to: string; count?: number }[] = [
    { section: 'dashboard', label: 'Dashboard', accessibleLabel: 'My Dashboard', to: '/participant?edition=' + encoded },
    { section: 'explore', label: 'Explore', accessibleLabel: 'Explore events', to: '/editions/' + encoded + '/events' },
    { section: 'registrations', label: 'My entries', accessibleLabel: 'My Registrations', to: '/participant/editions/' + encoded + '/events', count: registrationCount },
    { section: 'fees', label: 'Fees', accessibleLabel: 'Registration Summary', to: '/participant/editions/' + encoded + '/cart', count: feeCount },
  ]
  return <nav aria-label="Edition registration navigation" className="participant-nav grid grid-cols-4 gap-1 rounded-xl lg:max-w-4xl lg:gap-2 lg:p-2 border border-border bg-surface p-1">
    {links.map(link => <Link key={link.section} to={link.to} aria-label={link.accessibleLabel + (link.count === undefined ? '' : ' (' + link.count + ')')} aria-current={link.section === current ? 'page' : undefined} className={`flex min-h-12 min-w-0 flex-wrap items-center justify-center gap-1 rounded-lg px-1 py-2 text-center text-xs font-bold leading-tight sm:px-3 sm:text-sm ${link.section === current ? 'bg-primary text-white' : 'text-primary hover:bg-primary/5'}`}>
      <span className="max-w-full break-words">{link.label}</span>{link.count !== undefined && <span aria-hidden="true" className={`rounded-md px-1.5 py-0.5 text-[10px] tabular-nums ${link.section === current ? 'bg-white/20' : 'bg-primary/10'}`}>{link.count}</span>}
    </Link>)}
  </nav>
}
