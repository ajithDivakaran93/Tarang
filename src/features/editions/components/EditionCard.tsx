import { Link } from 'react-router-dom'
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
    <article className={`group relative overflow-hidden rounded-panel border bg-surface-elevated shadow-panel transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-primary/35 ${featured ? 'border-primary/30' : 'border-border'}`}>
      <div className={`h-1.5 ${featured ? 'bg-accent' : 'bg-primary/18'}`} />
      <div className="p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          {featured && <span className="rounded-full bg-accent/25 px-3 py-1 text-xs font-bold text-warning">Featured edition</span>}
          <EditionStatusBadge status={edition.status} />
        </div>

        <div className="mt-5 flex items-start gap-4">
          {edition.branding.logoUrl && (
            <div className="hidden h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface p-2 sm:flex">
              <img src={edition.branding.logoUrl} alt="" className="max-h-full max-w-full object-contain" />
            </div>
          )}
          <div className="min-w-0">
            {edition.seasonLabel && <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">{edition.seasonLabel}</p>}
            <h2 className="mt-1 text-xl font-bold tracking-tight text-text-primary sm:text-2xl">{title}</h2>
            {edition.branding.subtitle && <p className="mt-2 line-clamp-2 text-sm leading-6 text-text-secondary">{edition.branding.subtitle}</p>}
          </div>
        </div>

        <dl className="mt-6 grid gap-4 border-y border-border py-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Festival dates</dt>
            <dd className="mt-1 text-sm font-semibold text-text-primary">{formatDateRange(edition.startDate, edition.endDate)}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Registration</dt>
            <dd className={`mt-1 text-sm font-semibold ${registrationOpen ? 'text-success' : 'text-text-primary'}`}>{registrationStatusMessage(edition)}</dd>
          </div>
        </dl>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Link to={`/editions/${encodeURIComponent(edition.id)}`} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:border-primary/40 hover:bg-primary/5">
            View edition
          </Link>
          {registrationOpen && (
            <Link to={`/editions/${encodeURIComponent(edition.id)}/register`} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-text-on-primary shadow-lift transition-[background-color,transform] hover:-translate-y-px hover:bg-primary-hover">
              Register
            </Link>
          )}
        </div>
      </div>
    </article>
  )
}
