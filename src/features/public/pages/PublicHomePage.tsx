import { AuthorizedTestEditions } from '@/features/editions/components/AuthorizedTestEditions'
import { useEffect, useState } from 'react'
import type { Edition } from '@/features/editions/types/edition'
import { publicEditionService } from '@/features/editions/services/publicEditionServiceInstance'
import { formatDateRange, getRegistrationAvailability, registrationStatusMessage } from '@/features/editions/services/publicEditionPresentation'
import { EditionStatusBadge } from '@/features/editions/components/EditionStatusBadge'
import { FestivalImage } from '@/shared/ui/FestivalImage'
import { LinkButton } from '@/shared/ui/LinkButton'
import { PageContainer } from '@/shared/ui/PageContainer'
import { PublicSectionHeading } from '../components/PublicSectionHeading'

interface FeaturedEditionReader {
  discover(): Promise<{ featuredEdition: Edition | null; editions: Edition[] }>
}

type FeaturedState =
  | { status: 'LOADING' }
  | { status: 'READY'; featuredEdition: Edition | null; editions: Edition[] }
  | { status: 'ERROR' }

export function PublicHomePage({ service = publicEditionService }: { service?: FeaturedEditionReader }) {
  const [featured, setFeatured] = useState<FeaturedState>({ status: 'LOADING' })

  useEffect(() => {
    let active = true
    void service.discover()
      .then((discovery) => active && setFeatured({ status: 'READY', ...discovery }))
      .catch(() => active && setFeatured({ status: 'ERROR' }))
    return () => { active = false }
  }, [service])

  const featuredEdition = featured.status === 'READY' && featured.featuredEdition?.isPublic && !featured.featuredEdition.isTest ? featured.featuredEdition : null
  const otherEditions = featured.status === 'READY'
    ? featured.editions.filter((edition) => edition.isPublic && !edition.isTest && edition.id !== featuredEdition?.id).slice(0, 3)
    : []
  const registrationOpen = featuredEdition
    ? getRegistrationAvailability(featuredEdition.status) === 'OPEN'
    : false

  return (
    <div className="overflow-hidden bg-lavender">
      <section className="relative isolate min-h-[43rem] overflow-hidden bg-public-deep text-white sm:min-h-[48rem] lg:min-h-[52rem]">
        <FestivalImage
          src="/media/tarang-hero.webp"
          alt="Classical dancer performing amid magenta and cyan festival lights"
          loading="eager"
          fetchPriority="high"
          frameClassName="absolute inset-0 h-full w-full"
          className="h-full w-full object-cover object-[58%_center] sm:object-center"
        />
        <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(90deg,rgba(24,1,36,0.98)_0%,rgba(24,1,36,0.84)_42%,rgba(24,1,36,0.28)_72%,rgba(24,1,36,0.56)_100%)]" />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-public-deep to-transparent" />
        <div aria-hidden="true" className="festival-grid absolute inset-0 opacity-40 [mask-image:linear-gradient(to_right,black,transparent_65%)]" />

        <PageContainer className="relative flex min-h-[43rem] flex-col justify-between py-14 sm:min-h-[48rem] sm:py-20 lg:min-h-[52rem] lg:py-24">
          <div className="motion-enter max-w-4xl">
            <p className="flex items-center gap-3 text-xs font-bold uppercase tracking-[0.26em] text-festival-cyan"><span className="h-px w-10 bg-festival-cyan" />All-Kerala Techies Arts Festival</p>
            <h1 className="mt-6 max-w-4xl text-5xl font-bold leading-[0.92] tracking-[-0.055em] sm:text-7xl lg:text-[6.7rem]">Where Kerala's tech community takes the <span className="text-accent">stage.</span></h1>
            <p className="mt-7 max-w-2xl text-base leading-7 text-white/75 sm:text-lg">A recurring cultural festival where technology professionals meet through performance, creativity and community—one edition at a time.</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <LinkButton to="/events">Explore events</LinkButton>
              <LinkButton to="/editions" variant={featuredEdition ? "inverse" : "primary"}>Explore public editions</LinkButton>
              {featuredEdition && <LinkButton to={`/editions/${encodeURIComponent(featuredEdition.id)}`} variant="inverse">View featured edition</LinkButton>}
            </div>
          </div>

          <div className="motion-enter-delay mt-16 grid gap-4 border-t border-white/20 pt-6 md:grid-cols-[1fr_auto] md:items-end">
            <div aria-live="polite">
              {featured.status === 'LOADING' && <p className="text-sm font-semibold text-white/60">Finding the featured public edition…</p>}
              {featured.status === 'ERROR' && <p className="text-sm font-semibold text-white/60">Featured edition details are temporarily unavailable.</p>}
              {featured.status === 'READY' && !featuredEdition && <p className="text-sm font-semibold text-white/60">No public edition is featured yet.</p>}
              {featuredEdition && (
                <div>
                  <div className="flex flex-wrap items-center gap-3"><EditionStatusBadge status={featuredEdition.status} inverse /><span className="text-xs font-bold uppercase tracking-[0.2em] text-white/50">Featured public edition</span></div>
                  <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">{featuredEdition.branding.title ?? featuredEdition.name}</h2>
                  <p className="mt-2 text-sm text-white/70">{formatDateRange(featuredEdition.startDate, featuredEdition.endDate)} · {registrationStatusMessage(featuredEdition)}</p>
                </div>
              )}
            </div>
            {featuredEdition && registrationOpen && (
              <LinkButton to={`/editions/${encodeURIComponent(featuredEdition.id)}/register`} className="md:min-w-48">Start registration</LinkButton>
            )}
          </div>
        </PageContainer>
      </section>

      <section className="bg-lavender py-10 sm:py-14" aria-labelledby="explore-programme-heading">
        <PageContainer className="grid items-center gap-5 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <h2 id="explore-programme-heading" className="text-3xl font-bold tracking-tight text-primary sm:text-4xl">Find your stage.</h2>
            <p className="mt-2 max-w-xl text-text-secondary">Discover the festival programme, competition guidelines and entry fees.</p>
          </div>
          <LinkButton to="/events" className="w-full sm:w-auto">Explore all events</LinkButton>
        </PageContainer>
      </section>

      <PageContainer className="empty:hidden py-6"><AuthorizedTestEditions /></PageContainer>

      <section className="bg-public-deep pb-20 text-white sm:pb-28">
        <PageContainer>
          <PublicSectionHeading eyebrow="A festival in motion" title="Rooted in culture. Alive with new energy." description="Tarang brings classical forms, contemporary performance and the technology community onto one shared stage." inverse />
          <div className="mt-10 grid gap-4 lg:grid-cols-12 lg:grid-rows-2">
            <article className="group relative min-h-80 overflow-hidden rounded-[1.75rem] lg:col-span-7 lg:row-span-2 lg:min-h-[38rem]">
              <FestivalImage src="/media/tarang-stage.webp" alt="Tarang dancers performing with handheld drums on stage" loading="lazy" frameClassName="absolute inset-0 h-full" className="transition-transform duration-700 group-hover:scale-[1.02]" />
              <div className="absolute inset-0 bg-gradient-to-t from-public-deep via-public-deep/10 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8"><p className="text-xs font-bold uppercase tracking-[0.22em] text-festival-cyan">Main stage</p><h3 className="mt-2 text-3xl font-bold tracking-tight">Tradition, amplified.</h3></div>
            </article>
            <article className="group relative min-h-72 overflow-hidden rounded-[1.75rem] lg:col-span-5">
              <FestivalImage src="/media/tarang-kathakali.webp" alt="Kathakali artist performing on a lamp-lit stage" loading="lazy" frameClassName="absolute inset-0 h-full" className="object-[center_35%] transition-transform duration-700 group-hover:scale-[1.02]" />
              <div className="absolute inset-0 bg-gradient-to-t from-public-deep/90 via-transparent to-transparent" />
              <h3 className="absolute bottom-0 p-6 text-xl font-bold">Kerala's stories, centre stage.</h3>
            </article>
            <article className="group relative min-h-72 overflow-hidden rounded-[1.75rem] lg:col-span-5">
              <FestivalImage src="/media/tarang-ensemble.webp" alt="Group performance by Tarang participants on a festival stage" loading="lazy" frameClassName="absolute inset-0 h-full" className="transition-transform duration-700 group-hover:scale-[1.02]" />
              <div className="absolute inset-0 bg-gradient-to-t from-public-deep/90 via-transparent to-transparent" />
              <h3 className="absolute bottom-0 p-6 text-xl font-bold">A community that performs together.</h3>
            </article>
          </div>
        </PageContainer>
      </section>

      <section className="py-20 sm:py-28">
        <PageContainer>
          <PublicSectionHeading
            eyebrow="Every edition is its own chapter"
            title="Discover what is live, what is next, and what came before."
            description="Edition dates, public visibility and registration availability always come from the configured Tarang edition—not from hardcoded campaign assumptions."
            action={<LinkButton to="/editions" variant="secondary">Browse all editions</LinkButton>}
          />
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {otherEditions.length > 0 ? otherEditions.map((edition, index) => (
              <article key={edition.id} className="border-t border-primary/20 pt-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-bold text-action">{String(index + 1).padStart(2, '0')}</span>
                  <EditionStatusBadge status={edition.status} />
                </div>
                <h3 className="mt-8 text-2xl font-bold tracking-tight text-text-primary">{edition.branding.title ?? edition.name}</h3>
                <p className="mt-3 text-sm leading-6 text-text-secondary">{formatDateRange(edition.startDate, edition.endDate)}</p>
                <LinkButton to={`/editions/${encodeURIComponent(edition.id)}`} variant="secondary" className="mt-6 w-full">View edition</LinkButton>
              </article>
            )) : (
              <div className="md:col-span-3 rounded-[1.5rem] border border-primary/10 bg-surface px-6 py-8 text-center shadow-panel">
                <h3 className="text-xl font-bold text-text-primary">The public edition archive is growing.</h3>
                <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-text-secondary">Only editions explicitly published by Tarang organizers appear here. Browse the edition directory for the latest available chapter.</p>
              </div>
            )}
          </div>
        </PageContainer>
      </section>

      <section className="pb-20 sm:pb-28">
        <PageContainer>
          <div className="relative overflow-hidden rounded-[2rem] bg-public-purple px-6 py-10 text-white shadow-festival sm:px-10 sm:py-14 lg:px-16">
            <div aria-hidden="true" className="festival-noise absolute inset-0" />
            <div className="relative grid gap-10 lg:grid-cols-[1fr_0.72fr] lg:items-end">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.24em] text-festival-cyan">Partnerships</p>
                <h2 className="mt-4 max-w-3xl text-4xl font-bold leading-[1.02] tracking-[-0.04em] sm:text-5xl">Help culture and community take the stage.</h2>
              </div>
              <p className="text-sm leading-7 text-white/70">Tarang's official sponsorship programme is managed by its organizers. Partner identities, packages and endorsements will appear only when approved and configured—never as fabricated placeholder content.</p>
            </div>
          </div>
        </PageContainer>
      </section>
    </div>
  )
}
