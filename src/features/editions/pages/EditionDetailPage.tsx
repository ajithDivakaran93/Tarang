import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { FestivalImage } from '@/shared/ui/FestivalImage'
import { LinkButton } from '@/shared/ui/LinkButton'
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
    <div className="space-y-7 sm:space-y-10">
      <Link to="/editions" className="inline-flex min-h-11 items-center text-sm font-bold text-primary hover:text-primary-hover">← All editions</Link>
      <section className="motion-enter relative overflow-hidden rounded-[2rem] bg-public-purple px-6 py-10 text-white shadow-festival sm:px-10 sm:py-14 lg:px-14 lg:py-20">
        <div aria-hidden="true" className="festival-noise absolute inset-0" />
        <div aria-hidden="true" className="festival-grid absolute inset-0 opacity-50 [mask-image:linear-gradient(to_right,black,transparent_70%)]" />
        <div aria-hidden="true" className="absolute bottom-0 left-0 h-1.5 w-32 bg-accent" />
        <div className="relative flex flex-col gap-9 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2"><EditionStatusBadge status={edition.status} inverse />{edition.isFeatured && <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-text-primary">Featured</span>}</div>
            {edition.seasonLabel && <p className="mt-7 text-xs font-bold uppercase tracking-[0.22em] text-festival-cyan">{edition.seasonLabel}</p>}
            <h1 className="mt-3 text-4xl font-bold leading-[0.98] tracking-[-0.045em] sm:text-5xl lg:text-6xl">{title}</h1>
            {edition.branding.subtitle && <p className="mt-5 max-w-2xl text-base leading-7 text-white/70 sm:text-lg">{edition.branding.subtitle}</p>}
            <p className="mt-7 text-sm font-semibold text-white/75">{formatDateRange(edition.startDate, edition.endDate)}</p>
          </div>
          {edition.branding.logoUrl && <FestivalImage src={edition.branding.logoUrl} alt={`${title} logo`} loading="eager" frameClassName="h-32 w-full max-w-56 rounded-2xl border border-white/20 bg-white p-4 lg:h-40" className="object-contain" fallbackLabel="Edition logo unavailable" />}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.55fr)]">
        <Panel className="p-6 sm:p-9">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-action">Edition information</p>
          <h2 className="mt-3 text-2xl font-bold text-text-primary">Festival schedule</h2>
          <dl className="mt-7 divide-y divide-border border-y border-border">
            <div className="grid gap-1 py-5 sm:grid-cols-[10rem_1fr]"><dt className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Festival</dt><dd className="font-bold text-text-primary">{formatDateRange(edition.startDate, edition.endDate)}</dd></div>
            <div className="grid gap-1 py-5 sm:grid-cols-[10rem_1fr]"><dt className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Registration</dt><dd className="font-bold text-text-primary">{formatRegistrationWindow(edition)}</dd></div>
          </dl>
          <Link to={`/editions/${encodeURIComponent(edition.id)}/events`} className="mt-7 inline-flex min-h-11 items-center font-bold text-primary hover:text-primary-hover">Explore published events →</Link>
        </Panel>
        <Panel className="relative overflow-hidden p-6 sm:p-9">
          <div aria-hidden="true" className={`absolute inset-x-0 top-0 h-1.5 ${registrationOpen ? 'bg-success' : 'bg-accent'}`} />
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-action">Registration</p>
          <h2 className="mt-3 text-2xl font-bold text-text-primary">{registrationStatusMessage(edition)}</h2>
          <p className="mt-3 text-sm leading-6 text-text-secondary">Registration availability follows the edition lifecycle and is never inferred from dates alone.</p>
          {registrationOpen ? (
            <LinkButton to={`/editions/${encodeURIComponent(edition.id)}/register`} className="mt-7 w-full">Start registration</LinkButton>
          ) : (
            <div className="mt-6 rounded-xl border border-border bg-background p-4 text-sm font-medium text-text-secondary">Registration entry is unavailable for this lifecycle stage.</div>
          )}
        </Panel>
      </div>
    </div>
  )
}
