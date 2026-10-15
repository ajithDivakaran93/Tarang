import { Link } from 'react-router-dom'
import { FestivalImage } from '@/shared/ui/FestivalImage'
import { LinkButton } from '@/shared/ui/LinkButton'
import type { Edition } from '../types/edition'
import { EditionStatusBadge } from './EditionStatusBadge'
import {
  formatDateRange,
  getRegistrationAvailability,
  registrationStatusMessage,
} from '../services/publicEditionPresentation'

export function EditionCard({ edition, featured = false }: { edition: Edition; featured?: boolean }) {
  const registrationOpen = getRegistrationAvailability(edition.status) === 'OPEN'
  const title = edition.branding.title ?? edition.name

  return (
    <article className={`group relative overflow-hidden rounded-[1.75rem] border shadow-panel transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-1 ${featured ? 'border-white/10 bg-public-purple text-white shadow-festival' : 'border-border bg-surface-elevated'}`}>
      <div className={`h-1.5 ${featured ? 'bg-accent' : 'bg-primary/20'}`} />
      <div aria-hidden="true" className={featured ? 'festival-noise absolute inset-0' : 'absolute -right-20 -top-20 h-48 w-48 rounded-full bg-primary/5'} />
      <div className="relative p-5 sm:p-7 lg:p-8">
        <div className="flex flex-wrap items-center gap-2">
          {featured && <span className="rounded-full bg-action px-3 py-1 text-xs font-bold text-white">Featured edition</span>}
          <EditionStatusBadge status={edition.status} inverse={featured} />
        </div>

        <div className="mt-7 flex items-start gap-4">
          {edition.branding.logoUrl && (
            <FestivalImage
              src={edition.branding.logoUrl}
              alt={`${title} logo`}
              loading="lazy"
              frameClassName="hidden h-16 w-24 shrink-0 rounded-xl border border-white/20 bg-white p-2 sm:block"
              className="object-contain"
              fallbackLabel="Edition logo unavailable"
            />
          )}
          <div className="min-w-0">
            {edition.seasonLabel && <p className={`text-xs font-bold uppercase tracking-[0.18em] ${featured ? 'text-festival-cyan' : 'text-action'}`}>{edition.seasonLabel}</p>}
            <h2 className={`mt-1 text-2xl font-bold tracking-tight sm:text-3xl ${featured ? 'text-white' : 'text-text-primary'}`}>{title}</h2>
            {edition.branding.subtitle && <p className={`mt-3 line-clamp-2 text-sm leading-6 ${featured ? 'text-white/70' : 'text-text-secondary'}`}>{edition.branding.subtitle}</p>}
          </div>
        </div>

        <dl className={`mt-7 grid gap-4 border-y py-5 sm:grid-cols-2 ${featured ? 'border-white/20' : 'border-border'}`}>
          <div>
            <dt className={`text-xs font-semibold uppercase tracking-wide ${featured ? 'text-white/50' : 'text-text-secondary'}`}>Festival dates</dt>
            <dd className={`mt-1 text-sm font-semibold ${featured ? 'text-white' : 'text-text-primary'}`}>{formatDateRange(edition.startDate, edition.endDate)}</dd>
          </div>
          <div>
            <dt className={`text-xs font-semibold uppercase tracking-wide ${featured ? 'text-white/50' : 'text-text-secondary'}`}>Registration</dt>
            <dd className={`mt-1 text-sm font-semibold ${featured ? (registrationOpen ? 'text-festival-cyan' : 'text-white') : (registrationOpen ? 'text-success' : 'text-text-primary')}`}>{registrationStatusMessage(edition)}</dd>
          </div>
        </dl>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          {featured ? <LinkButton to={`/editions/${encodeURIComponent(edition.id)}`} variant="inverse">View edition</LinkButton> : <Link to={`/editions/${encodeURIComponent(edition.id)}`} className="inline-flex min-h-12 items-center justify-center rounded-xl border border-border bg-surface px-5 py-3 text-sm font-bold text-primary transition-colors hover:border-primary/30 hover:bg-lavender">View edition</Link>}
          {registrationOpen && (
            <LinkButton to={`/editions/${encodeURIComponent(edition.id)}/register`}>Register</LinkButton>
          )}
        </div>
      </div>
    </article>
  )
}
