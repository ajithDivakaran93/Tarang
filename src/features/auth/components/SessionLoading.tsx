import { TarangLogo } from '@/shared/brand/TarangLogo'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'

export function SessionLoading() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-background px-4 py-12">
      <Panel role="status" className="motion-enter w-full max-w-md p-8 text-center">
        <TarangLogo className="mx-auto w-full max-w-[15rem]" />
        <div className="mt-8"><LoadingIndicator label="Loading your Tarang session" /></div>
        <p className="mt-4 text-sm font-medium text-text-primary">Preparing your Tarang session</p>
        <p className="mt-1 text-xs text-text-secondary">Securely restoring your identity…</p>
      </Panel>
    </div>
  )
}
