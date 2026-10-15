import { Link } from 'react-router-dom'
import { TarangLogo } from '@/shared/brand/TarangLogo'
import { PageContainer } from '@/shared/ui/PageContainer'

export function SiteFooter() {
  return (
    <footer className="bg-public-deep text-white">
      <PageContainer className="grid gap-10 border-t border-white/10 py-10 sm:py-14 lg:grid-cols-[1.1fr_0.65fr_0.65fr]">
        <div className="max-w-md">
          <TarangLogo surface="dark" className="w-36" imageClassName="max-h-14" />
          <p className="mt-5 text-sm leading-6 text-white/60">A recurring arts festival platform for Kerala's technology community. Every edition keeps its own identity, programme and participant journey.</p>
        </div>
        <div>
          <h2 className="text-xs font-bold uppercase tracking-[0.22em] text-festival-cyan">Explore</h2>
          <ul className="mt-4 space-y-3 text-sm font-semibold text-white/70">
            <li><Link to="/" className="hover:text-white">Home</Link></li>
            <li><Link to="/editions" className="hover:text-white">Public editions</Link></li>
            <li><Link to="/auth" className="hover:text-white">Participant sign in</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="text-xs font-bold uppercase tracking-[0.22em] text-festival-cyan">Partnerships</h2>
          <p className="mt-4 text-sm leading-6 text-white/60">Official sponsorship opportunities and contacts are shared by Tarang organizers. No partner endorsements are implied here.</p>
        </div>
      </PageContainer>
      <PageContainer className="border-t border-white/10 py-5 text-xs text-white/50">
        Tarang · All-Kerala technology community arts festival
      </PageContainer>
    </footer>
  )
}
