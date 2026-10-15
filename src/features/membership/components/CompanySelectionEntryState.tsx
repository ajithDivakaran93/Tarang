import { Panel } from '@/shared/ui/Panel'

export function CompanySelectionEntryState() {
  return (
    <Panel className="relative overflow-hidden p-6 sm:p-9">
      <div aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-accent" />
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-action">Next registration step</p>
      <h2 className="mt-3 text-3xl font-bold tracking-tight text-text-primary">Company selection is coming next</h2>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-text-secondary">Your identity and edition are ready. Choosing an existing company or requesting another company will be enabled after the next registration workflow review. No membership has been created yet.</p>
    </Panel>
  )
}
