import { AuthorizedTestEditions } from '@/features/editions/components/AuthorizedTestEditions'
import { useEffect, useState } from 'react'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { PublicSectionHeading } from '@/features/public/components/PublicSectionHeading'
import { EditionCard } from '../components/EditionCard'
import { publicEditionService } from '../services/publicEditionServiceInstance'
import type { PublicEditionDiscovery } from '../services/PublicEditionService'

interface DiscoveryService {
  discover(): Promise<PublicEditionDiscovery>
}

type DiscoveryState =
  | { status: 'LOADING' }
  | { status: 'READY'; discovery: PublicEditionDiscovery }
  | { status: 'ERROR' }

export function EditionDiscoveryPage({ service = publicEditionService }: { service?: DiscoveryService }) {
  const [state, setState] = useState<DiscoveryState>({ status: 'LOADING' })

  useEffect(() => {
    let active = true
    void service.discover()
      .then((discovery) => active && setState({ status: 'READY', discovery }))
      .catch(() => active && setState({ status: 'ERROR' }))
    return () => { active = false }
  }, [service])

  return (
    <div className="space-y-10 sm:space-y-14">
      <header className="relative overflow-hidden rounded-[2rem] bg-public-purple px-6 py-10 text-white shadow-festival sm:px-10 sm:py-14 lg:px-14 lg:py-16">
        <div aria-hidden="true" className="festival-noise absolute inset-0" />
        <div aria-hidden="true" className="festival-grid absolute inset-0 opacity-50 [mask-image:linear-gradient(to_right,black,transparent)]" />
        <div className="relative max-w-4xl">
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-festival-cyan">Festival editions</p>
          <h1 className="mt-4 text-4xl font-bold leading-[0.98] tracking-[-0.045em] sm:text-5xl lg:text-6xl">Every edition opens a new stage.</h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-white/70 sm:text-lg">Explore public Tarang editions, actual festival dates and lifecycle-based registration availability across Kerala's technology community.</p>
        </div>
      </header>

      <AuthorizedTestEditions />

      {state.status === 'LOADING' && (
        <Panel className="flex min-h-64 items-center justify-center border-primary/10 p-8">
          <div className="text-center"><LoadingIndicator label="Loading public editions" /><p className="mt-4 text-sm text-text-secondary">Loading public editions…</p></div>
        </Panel>
      )}

      {state.status === 'ERROR' && <Alert tone="error">Public editions could not be loaded. Check your connection and try again.</Alert>}

      {state.status === 'READY' && state.discovery.editions.length === 0 && (
        <Panel className="p-8 text-center sm:p-14">
          <span aria-hidden="true" className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-2xl text-action">✦</span>
          <h2 className="mt-5 text-xl font-bold text-text-primary">No public editions yet</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-text-secondary">A Tarang edition will appear here when its organizers make it public.</p>
        </Panel>
      )}

      {state.status === 'READY' && state.discovery.editions.length > 0 && (
        <div className="space-y-8">
          {state.discovery.featuredEdition && (
            <section aria-labelledby="featured-edition-title" className="motion-enter">
              <h2 id="featured-edition-title" className="sr-only">Featured edition</h2>
              <EditionCard edition={state.discovery.featuredEdition} featured />
            </section>
          )}
          {state.discovery.editions.some((edition) => edition.id !== state.discovery.featuredEdition?.id) && <section aria-labelledby="all-editions-title" className="pt-2">
            <PublicSectionHeading eyebrow="Edition archive" title="More public editions" action={<p className="text-sm font-semibold text-text-secondary">{state.discovery.editions.length} available</p>} />
            <div className="mt-7 grid gap-5 lg:grid-cols-2">
              {state.discovery.editions.filter((edition) => edition.id !== state.discovery.featuredEdition?.id).map((edition) => (
                <EditionCard key={edition.id} edition={edition} />
              ))}
            </div>
          </section>}
        </div>
      )}
    </div>
  )
}
