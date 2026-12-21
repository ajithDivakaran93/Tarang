import { useEffect, useState } from 'react'
import { editionService } from '@/features/editions/services/editionServiceInstance'
import { Link, useMatch, useLocation } from 'react-router-dom'
import { adminRegistrationPath } from '../services/adminRegistrationRoutes'

export function AdminEditionNav() {
  const { search } = useLocation()
  const match = useMatch('/admin/editions/:editionId/*')
  const editionId = match?.params.editionId
  const scopedId = editionId === 'new' ? null : editionId
  const [context, setContext] = useState<{ id: string; name: string; isTest: boolean } | null>(null)
  useEffect(() => {
    if (!scopedId) return
    let active = true
    void editionService.getById(scopedId).then(edition => {
      if (active && edition) setContext({ id: scopedId, name: edition.name, isTest: edition.isTest === true })
    }).catch(() => { /* The destination page handles data-access errors. */ })
    return () => { active = false }
  }, [scopedId])
  if (!editionId || !scopedId) return null

  const root = '/admin/editions/' + encodeURIComponent(editionId)
  const section = match?.params['*']?.split('/')[0] || 'settings'
  const tabs = [
    { id: 'settings', label: 'Settings', to: root },
    { id: 'events', label: 'Events', to: root + '/events' },
    { id: 'registrations', label: 'Registrations', to: adminRegistrationPath(editionId, section === 'registrations' ? new URLSearchParams(search).get('event') : null) },
    { id: 'company-requests', label: 'Company requests', to: root + '/company-requests' },
    { id: 'company-accounts', label: 'Company accounts', to: root + '/company-accounts' },
  ]
  return (
    <nav aria-label="Edition administration" className="rounded-xl border border-border bg-surface p-1.5 xl:p-3">
      <p className="px-2 pb-1 text-xs font-semibold text-text-secondary xl:pb-3 xl:text-sm xl:font-bold xl:text-primary">{context?.id === scopedId ? context.name + (context.isTest ? ' · Test edition' : '') : 'Edition workspace'}</p>
      <div className="grid grid-cols-3 gap-1 lg:grid-cols-5 xl:grid-cols-1">
        {tabs.map(tab => <Link key={tab.id} to={tab.to} aria-current={section === tab.id ? 'page' : undefined}
          className={`flex min-h-11 min-w-0 items-center justify-center rounded-lg px-1 py-2 text-center text-xs font-semibold sm:text-sm xl:justify-start xl:px-4 ${section === tab.id ? 'bg-primary/10 text-primary ring-1 ring-inset ring-primary/20' : 'text-text-secondary hover:bg-background'}`}>{tab.label}</Link>)}
      </div>
    </nav>
  )
}
