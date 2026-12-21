import { Link } from 'react-router-dom'
import { DisciplineMark } from '@/features/events/components/DisciplineMark'
import { FestivalImage } from '@/shared/ui/FestivalImage'
import { LinkButton } from '@/shared/ui/LinkButton'
import { PageContainer } from '@/shared/ui/PageContainer'

// Existing festival photographs are atmospheric artwork, not descriptions of particular events.
const highlights = [
  { label: 'Dance', discipline: 'dance', image: '/media/tarang-hero.webp', position: 'object-[65%_center]' },
  { label: 'Music', discipline: 'music', image: '/media/tarang-stage.webp', position: 'object-center' },
  { label: 'Fine Arts', discipline: 'art', image: '/media/tarang-kathakali.webp', position: 'object-[center_35%]' },
] as const

export function HomeEventHighlights() {
  return <section className="bg-public-deep py-8 text-white sm:py-14" aria-labelledby="explore-programme-heading">
    <PageContainer>
      <div className="rounded-[1.5rem] border border-white/15 bg-public-purple p-4 sm:p-7 lg:p-9">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h2 id="explore-programme-heading" className="text-3xl font-bold tracking-tight sm:text-4xl">Find your stage.</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-white/75 sm:text-base">Discover the competitions that bring Kerala's tech community together.</p>
          </div>

        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 sm:mt-7 sm:gap-4">
          {highlights.map(item => <Link key={item.discipline} to={'/events?discipline=' + item.discipline} aria-label={'Explore ' + item.label + ' events'} className="group relative isolate flex aspect-[4/5] min-w-0 items-end overflow-hidden rounded-xl border border-white/15 bg-public-deep p-2 text-white transition-colors hover:border-festival-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-festival-cyan sm:aspect-[16/10] sm:p-4 lg:p-5">
            <FestivalImage src={item.image} alt="" loading="lazy" frameClassName="absolute inset-0 h-full" className={item.position + ' motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105'} />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-public-deep via-public-deep/55 to-public-deep/10" />
            <div className="relative min-w-0">
              <div className="hidden rounded-xl bg-surface sm:mb-2 sm:inline-flex"><DisciplineMark category={item.label} /></div>
              <h3 className="break-words text-sm font-bold leading-tight tracking-tight sm:text-2xl">{item.label}</h3>
            </div>
          </Link>)}
        </div>
        <LinkButton to="/events" className="mt-5 w-full sm:w-auto">Explore all events</LinkButton>
      </div>
    </PageContainer>
  </section>
}
