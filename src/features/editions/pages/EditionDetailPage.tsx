import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { EditionStatusBadge } from '../components/EditionStatusBadge'
import { publicEditionService } from '../services/publicEditionServiceInstance'
import {
  formatDateRange,
  formatRegistrationWindow,
  getRegistrationAvailability,
  registrationStatusMessage,
} from '../services/publicEditionPresentation'
import type { Edition } from '../types/edition'

interface DetailService {
  getById(id: string): Promise<Edition | null>
}

type DetailState =
  | { status: 'LOADING' }
  | { status: 'READY'; edition: Edition }
  | { status: 'NOT_FOUND' }
  | { status: 'ERROR' }

export function EditionDetailPage({ service = publicEditionService }: { service?: DetailService }) {
  const { editionId = '' } = useParams()
  const [state, setState] = useState<DetailState>({ status: 'LOADING' })

  useEffect(() => {
    let active = true
    setState({ status: 'LOADING' })
    void service.getById(editionId)
      .then((edition) => active && setState(edition ? { status: 'READY', edition } : { status: 'NOT_FOUND' }))
      .catch(() => active && setState({ status: 'ERROR' }))
    return () => { active = false }
  }, [editionId, service])

  if (state.status === 'LOADING') return <Panel className="flex min-h-64 items-center justify-center p-8"><LoadingIndicator label="Loading edition" /></Panel>
  if (state.status === 'ERROR') return <Alert tone="error">This edition could not be loaded. Check your connection and try again.</Alert>
  if (state.status === 'NOT_FOUND') return <Alert tone="info">This public edition is unavailable or does not exist.</Alert>

  const { edition } = state
  const registrationOpen = getRegistrationAvailability(edition.status) === 'OPEN'
  const title = edition.branding.title ?? edition.name

  return (
    <div className="space-y-6 sm:space-y-8">
      <Link to="/editions" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:text-primary-hover">← All editions</Link>
      <section className="motion-enter relative overflow-hidden rounded-panel bg-primary px-6 py-8 text-text-on-primary shadow-panel sm:px-9 sm:py-10 lg:px-12 lg:py-14">
        <div aria-hidden="true" className="absolute -right-20 -top-28 h-80 w-80 rounded-full border-[52px] border-white/5" />
        <div aria-hidden="true" className="absolute bottom-0 left-10 h-1.5 w-24 rounded-full bg-accent" />
        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2"><EditionStatusBadge status={edition.status} inverse />{edition.isFeatured && <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-text-primary">Featured</span>}</div>
            {edition.seasonLabel && <p className="mt-5 text-xs font-bold uppercase tracking-[0.2em] text-white/65">{edition.seasonLabel}</p>}
            <h1 className="mt-2 text-3xl font-bold tracking-[-0.03em] sm:text-4xl lg:text-5xl">{title}</h1>
            {edition.branding.subtitle && <p className="mt-4 max-w-2xl text-base leading-7 text-white/78 sm:text-lg">{edition.branding.subtitle}</p>}
          </div>
          {edition.branding.logoUrl && <div className="flex h-28 w-full max-w-48 items-center justify-center rounded-xl bg-white p-4 lg:h-36"><img src={edition.branding.logoUrl} alt="" className="max-h-full max-w-full object-contain" /></div>}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.55fr)]">
        <Panel className="p-6 sm:p-8">
          <h2 className="text-xl font-bold text-text-primary">Edition schedule</h2>
          <dl className="mt-6 divide-y divide-border border-y border-border">
            <div className="py-4"><dt className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Festival</dt><dd className="mt-1 font-semibold text-text-primary">{formatDateRange(edition.startDate, edition.endDate)}</dd></div>
            <div className="py-4"><dt className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Registration window</dt><dd className="mt-1 font-semibold text-text-primary">{formatRegistrationWindow(edition)}</dd></div>
          </dl>
        </Panel>
        <Panel className="relative overflow-hidden p-6 sm:p-8">
          <div aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 ${registrationOpen ? 'bg-success' : 'bg-accent'}`} />
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Registration</p>
          <h2 className="mt-3 text-2xl font-bold text-text-primary">{registrationStatusMessage(edition)}</h2>
          <p className="mt-3 text-sm leading-6 text-text-secondary">Registration availability follows the edition lifecycle and is never inferred from dates alone.</p>
          {registrationOpen ? (
            <Link to={`/editions/${encodeURIComponent(edition.id)}/register`} className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-text-on-primary shadow-lift transition-[background-color,transform] hover:-translate-y-px hover:bg-primary-hover">Start registration</Link>
          ) : (
            <div className="mt-6 rounded-xl border border-border bg-background p-4 text-sm font-medium text-text-secondary">Registration entry is unavailable for this lifecycle stage.</div>
          )}
        </Panel>
      </div>
    </div>
  )
}
