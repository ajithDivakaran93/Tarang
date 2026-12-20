import { useEffect, useState } from 'react'
import { editionService } from '@/features/editions/services/editionServiceInstance'
import { Link, matchPath, useLocation } from 'react-router-dom'

export function AdminEditionNav() {
  const { pathname, search } = useLocation()
  const registrationRoute = pathname === '/admin/registrations'
  const match = matchPath('/admin/editions/:editionId/*', pathname)
  const editionId = registrationRoute ? new URLSearchParams(search).get('edition') : match?.params.editionId
  const scopedId = !registrationRoute && editionId === 'new' ? null : editionId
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
  const section = registrationRoute ? 'registrations' : match?.params['*']?.split('/')[0] || 'settings'
  const tabs = [
    { id: 'settings', label: 'Settings', to: root },
    { id: 'events', label: 'Events', to: root + '/events' },
    { id: 'registrations', label: 'Registrations', to: registrationRoute ? pathname + search : '/admin/registrations?edition=' + encodeURIComponent(editionId) },
    { id: 'company-requests', label: 'Company requests', to: root + '/company-requests' },
    { id: 'company-accounts', label: 'Company accounts', to: root + '/company-accounts' },
  ]
  return (
    <nav aria-label="Edition administration" className="rounded-2xl border border-border bg-surface p-2 xl:p-3">
      <p className="px-2 pb-1 text-xs font-semibold text-text-secondary xl:pb-3 xl:text-sm xl:font-bold xl:text-primary">{context?.id === scopedId ? context.name + (context.isTest ? ' · Test edition' : '') : 'Edition workspace'}</p>
      <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-1">
        {tabs.map(tab => <Link key={tab.id} to={tab.to} aria-current={section === tab.id ? 'page' : undefined}
          className={`flex min-h-12 items-center justify-center rounded-lg px-2 py-2 text-center text-xs font-semibold sm:text-sm xl:justify-start xl:px-4 ${section === tab.id ? 'bg-primary/10 text-primary ring-1 ring-inset ring-primary/20' : 'text-text-secondary hover:bg-background'}`}>{tab.label}</Link>)}
      </div>
    </nav>
  )
}
