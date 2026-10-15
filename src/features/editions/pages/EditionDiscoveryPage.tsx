import { useEffect, useState } from 'react'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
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
    <div className="space-y-8 sm:space-y-10">
      <header className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-primary">Festival editions</p>
        <h1 className="mt-3 text-3xl font-bold tracking-[-0.025em] text-text-primary sm:text-4xl lg:text-5xl">Find your Tarang</h1>
        <p className="mt-4 text-base leading-7 text-text-secondary sm:text-lg">Explore public Tarang editions, festival dates, and registration availability across Kerala’s technology community.</p>
      </header>

      {state.status === 'LOADING' && (
        <Panel className="flex min-h-64 items-center justify-center p-8">
          <div className="text-center"><LoadingIndicator label="Loading public editions" /><p className="mt-4 text-sm text-text-secondary">Loading public editions…</p></div>
        </Panel>
      )}

      {state.status === 'ERROR' && <Alert tone="error">Public editions could not be loaded. Check your connection and try again.</Alert>}

      {state.status === 'READY' && state.discovery.editions.length === 0 && (
        <Panel className="p-8 text-center sm:p-12">
          <span aria-hidden="true" className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/8 text-xl text-primary">✦</span>
          <h2 className="mt-5 text-xl font-bold text-text-primary">No public editions yet</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-text-secondary">A Tarang edition will appear here when its organizers make it public.</p>
        </Panel>
      )}

      {state.status === 'READY' && state.discovery.editions.length > 0 && (
        <div className="space-y-8">
          {state.discovery.featuredEdition && (
            <section aria-labelledby="featured-edition-title">
              <h2 id="featured-edition-title" className="sr-only">Featured edition</h2>
              <EditionCard edition={state.discovery.featuredEdition} featured />
            </section>
          )}
          {state.discovery.editions.some((edition) => edition.id !== state.discovery.featuredEdition?.id) && <section aria-labelledby="all-editions-title">
            <div className="mb-4 flex items-end justify-between gap-4">
              <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Edition archive</p><h2 id="all-editions-title" className="mt-1 text-2xl font-bold text-text-primary">More public editions</h2></div>
              <p className="text-sm text-text-secondary">{state.discovery.editions.length} available</p>
            </div>
            <div className="grid gap-5 lg:grid-cols-2">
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
