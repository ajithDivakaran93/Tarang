import { AuthorizedTestEditions } from '@/features/editions/components/AuthorizedTestEditions'
import { useEffect, useState } from 'react'
import type { Edition } from '@/features/editions/types/edition'
import { publicEditionService } from '@/features/editions/services/publicEditionServiceInstance'
import { formatDateRange, getRegistrationAvailability, registrationStatusMessage } from '@/features/editions/services/publicEditionPresentation'
import { EditionStatusBadge } from '@/features/editions/components/EditionStatusBadge'
import { FestivalImage } from '@/shared/ui/FestivalImage'
import { LinkButton } from '@/shared/ui/LinkButton'
import { PageContainer } from '@/shared/ui/PageContainer'
import { HomeEventHighlights } from '../components/HomeEventHighlights'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { Link } from 'react-router-dom'

interface FeaturedEditionReader {
  discover(): Promise<{ featuredEdition: Edition | null; editions: Edition[] }>
}

type FeaturedState =
  | { status: 'LOADING' }
  | { status: 'READY'; featuredEdition: Edition | null; editions: Edition[] }
  | { status: 'ERROR' }

export function PublicHomePage({ service = publicEditionService }: { service?: FeaturedEditionReader }) {
  const { session } = useAuth()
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

  const signedIn = session.status === 'AUTHENTICATED'

  return (
    <div className="bg-public-deep text-white">
      <section className="relative isolate overflow-hidden">
        <FestivalImage
          src="/media/tarang-hero.webp"
          alt="Classical dancer performing amid magenta and cyan festival lights"
          loading="eager"
          fetchPriority="high"
          frameClassName="absolute inset-0 h-full w-full"
          className="object-[62%_center] sm:object-center"
        />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-public-deep/95 via-public-deep/70 to-public-deep/20" />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-public-deep to-transparent" />
        <PageContainer className="relative flex min-h-[24rem] items-center py-14 sm:min-h-[29rem] sm:py-20 lg:min-h-[34rem]">
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.17em] text-festival-cyan">All-Kerala Techies Arts Festival</p>
            <h1 className="mt-4 max-w-[12ch] text-[clamp(2.5rem,8vw,5.75rem)] font-bold leading-[1.02] tracking-[-0.05em]">Where talent takes the <span className="text-accent">stage.</span></h1>
            <p className="mt-4 max-w-md text-base leading-7 text-white/85 sm:text-lg">Celebrating creativity, culture and the spirit of Kerala's tech community.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <LinkButton to="/events">Explore events</LinkButton>
              <LinkButton to={signedIn ? '/participant' : '/auth'} variant="inverse">{signedIn ? 'My dashboard' : 'Sign in'}</LinkButton>
            </div>
          </div>
        </PageContainer>
      </section>

      {featuredEdition && <PageContainer className="pb-5">
        <section aria-label="Featured public edition" className="flex flex-wrap items-center justify-between gap-4 rounded-panel border border-white/15 bg-public-purple/70 p-4 sm:p-6">
          <div className="min-w-0">
            <EditionStatusBadge status={featuredEdition.status} inverse />
            <h2 className="mt-2 break-words text-xl font-bold sm:text-2xl">{featuredEdition.branding.title ?? featuredEdition.name}</h2>
            <p className="mt-1 text-sm leading-6 text-white/75">{formatDateRange(featuredEdition.startDate, featuredEdition.endDate)} · {registrationStatusMessage(featuredEdition)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <LinkButton to={`/editions/${encodeURIComponent(featuredEdition.id)}`} variant="inverse">View featured edition</LinkButton>
            {registrationOpen && <LinkButton to={`/editions/${encodeURIComponent(featuredEdition.id)}/register`}>Start registration</LinkButton>}
          </div>
        </section>
      </PageContainer>}

      <HomeEventHighlights />
      <PageContainer className="empty:hidden pb-8"><AuthorizedTestEditions surface="dark" /></PageContainer>

      <section className="py-8 sm:py-12" aria-labelledby="festival-gallery-title">
        <PageContainer>
          <h2 id="festival-gallery-title" className="text-2xl font-bold tracking-tight sm:text-4xl">Rooted in culture. Alive with energy.</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-white/75 sm:text-base">Kerala's traditions and today's talent, on one shared stage.</p>
          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4">
            <FestivalImage src="/media/tarang-stage.webp" alt="Tarang dancers performing with handheld drums on stage" loading="lazy" frameClassName="col-span-2 aspect-[2/1] rounded-xl sm:col-span-1 sm:aspect-[4/3]" />
            <FestivalImage src="/media/tarang-kathakali.webp" alt="Kathakali artist performing on a lamp-lit stage" loading="lazy" frameClassName="aspect-[4/3] rounded-xl" className="object-[center_35%]" />
            <FestivalImage src="/media/tarang-ensemble.webp" alt="Group performance by Tarang participants on a festival stage" loading="lazy" frameClassName="aspect-[4/3] rounded-xl" />
          </div>
        </PageContainer>
      </section>

      <section aria-labelledby="festival-editions-title" className="py-8 sm:py-12">
        <PageContainer>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-6">
            <h2 id="festival-editions-title" className="text-2xl font-bold tracking-tight sm:text-3xl">Festival editions</h2>
            <Link to="/editions" className="inline-flex min-h-11 items-center text-sm font-bold text-festival-cyan hover:underline">Explore public editions</Link>
          </div>
          {featured.status === 'ERROR' && <p role="status" className="mt-2 text-sm text-white/75">Edition details are temporarily unavailable.</p>}
          {otherEditions.length > 0 && <div className="mt-4 grid gap-3 md:grid-cols-3">{otherEditions.map(edition => (
            <article key={edition.id} className="rounded-xl border border-white/15 bg-public-purple/60 p-4">
              <EditionStatusBadge status={edition.status} inverse />
              <h3 className="mt-3 break-words text-xl font-bold">{edition.branding.title ?? edition.name}</h3>
              <p className="mt-2 text-sm text-white/75">{formatDateRange(edition.startDate, edition.endDate)}</p>
              <LinkButton to={`/editions/${encodeURIComponent(edition.id)}`} variant="inverse" className="mt-4">View edition</LinkButton>
            </article>
          ))}</div>}
        </PageContainer>
      </section>
    </div>
  )
}
