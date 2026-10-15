import { Link } from 'react-router-dom'
import { Panel } from '@/shared/ui/Panel'

export function PublicHomePage() {
  return (
    <div className="space-y-8">
      <section className="motion-enter relative overflow-hidden rounded-panel bg-primary px-6 py-10 text-text-on-primary shadow-panel sm:px-10 sm:py-14 lg:px-14 lg:py-20">
        <div aria-hidden="true" className="motion-ambient absolute -right-24 -top-28 h-96 w-96 rounded-full border-[64px] border-white/5" />
        <div aria-hidden="true" className="absolute bottom-0 left-[12%] h-1.5 w-28 rounded-full bg-accent" />
        <div className="relative max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-white/65">All-Kerala technology community arts festival</p>
          <h1 className="mt-4 text-4xl font-bold tracking-[-0.035em] sm:text-5xl lg:text-6xl">Every edition. One Tarang community.</h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-white/78 sm:text-lg">Discover public festival editions, check registration availability, and continue with your verified Tarang identity.</p>
          <Link to="/editions" className="mt-8 inline-flex min-h-12 items-center justify-center rounded-xl bg-accent px-5 py-3 text-sm font-bold text-text-primary shadow-lift transition-transform hover:-translate-y-px">Explore editions</Link>
        </div>
      </section>
      <Panel className="grid gap-6 p-6 sm:grid-cols-3 sm:p-8">
        {[
          ['Discover', 'See only editions organizers have made public.'],
          ['Understand', 'Review festival dates and lifecycle-based registration availability.'],
          ['Continue', 'Sign in securely when you are ready to begin registration.'],
        ].map(([title, copy], index) => <div key={title} className="border-l-2 border-primary/15 pl-4"><span className="text-xs font-bold text-primary">0{index + 1}</span><h2 className="mt-2 font-bold text-text-primary">{title}</h2><p className="mt-1 text-sm leading-6 text-text-secondary">{copy}</p></div>)}
      </Panel>
    </div>
  )
}
