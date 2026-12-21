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
    <div className="space-y-5 sm:space-y-8">
      <header className="rounded-xl bg-public-purple px-5 py-5 text-white sm:px-8">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Festival editions</h1>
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
