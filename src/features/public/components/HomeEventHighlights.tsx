import { Link } from 'react-router-dom'
import { DisciplineMark } from '@/features/events/components/DisciplineMark'
import { PageContainer } from '@/shared/ui/PageContainer'

const highlights = [
  { label: 'Dance', discipline: 'dance', color: 'text-accent bg-accent/10' },
  { label: 'Music', discipline: 'music', color: 'text-festival-cyan bg-festival-cyan/10' },
  { label: 'Fine Arts', discipline: 'art', color: 'text-lavender bg-white/10' },
] as const

export function HomeEventHighlights() {
  return <section className="py-6 sm:py-10" aria-labelledby="explore-programme-heading">
    <PageContainer>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="explore-programme-heading" className="text-2xl font-bold tracking-tight sm:text-4xl">Find your stage.</h2>
        <Link to="/events" className="inline-flex min-h-11 items-center text-sm font-bold text-festival-cyan hover:underline">Explore all events</Link>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-4">
        {highlights.map(item => <Link key={item.discipline} to={'/events?discipline=' + item.discipline} aria-label={'Explore ' + item.label + ' events'} className="group relative flex min-w-0 flex-col items-center justify-center gap-3 overflow-hidden rounded-xl border border-white/15 bg-public-purple/70 px-2 py-5 text-center transition-colors hover:border-festival-cyan hover:bg-public-purple focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-festival-cyan sm:gap-4 sm:py-8">
          <DisciplineMark category={item.label} className={item.color + ' sm:h-16 sm:w-16'} />
          <h3 className="break-words text-sm font-bold leading-tight sm:text-xl">{item.label}</h3>
        </Link>)}
      </div>
    </PageContainer>
  </section>
}
