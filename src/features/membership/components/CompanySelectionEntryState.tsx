import { Panel } from '@/shared/ui/Panel'

export function CompanySelectionEntryState() {
  return (
    <Panel className="relative overflow-hidden p-6 sm:p-8">
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-accent" />
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Next registration step</p>
      <h2 className="mt-3 text-2xl font-bold text-text-primary">Company selection is coming next</h2>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-text-secondary">Your identity and edition are ready. Choosing an existing company or requesting another company will be enabled after the next registration workflow review. No membership has been created yet.</p>
    </Panel>
  )
}
