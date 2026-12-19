import { useToast } from '@/shared/ui/toastContext'
import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useEffect, useState } from 'react'
import { Button } from '@/shared/ui/Button'
import { Panel } from '@/shared/ui/Panel'
import { Alert } from '@/shared/ui/Alert'
import { listSharedQuotas, saveSharedQuota, type SharedQuota } from '../services/sharedQuotaService'
import type { FestivalEvent } from '../types/event'

export function SharedQuotaAdmin({ editionId, events }: { editionId: string; events: FestivalEvent[] }) {
  const notify = useToast()
  const [quotas, setQuotas] = useState<SharedQuota[]>([])
  const [quotaId, setQuotaId] = useState('')
  const [maximum, setMaximum] = useState('3')
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let active = true
    void listSharedQuotas(editionId).then((items) => { if (active) { setQuotas(items); setReady(true) } }).catch(() => { if (active) setError('Unable to load quotas.') })
    return () => { active = false }
  }, [editionId])
  async function save() {
    if (!ready || busy || selected.length < 2 || selected.length > 20 || !quotaId.trim() || !/^\d+$/.test(maximum) || Number(maximum) < 1) return
    setBusy(true); setError('')
    try {
      const saved = await saveSharedQuota({ editionId, quotaId: quotaId.trim(), eventIds: selected, maximum: Number(maximum) })
      notify('success', 'Shared quota saved.')
      setQuotas((items) => [...items.filter((item) => item.quotaId !== saved.quotaId), saved])
    } catch { setError('Unable to save quota. Check edition status, event selection and overlapping quotas.') }
    finally { setBusy(false) }
  }
  return <Panel className="space-y-4 p-5">
    <h2 className="font-bold">Shared company entry quotas</h2>
    <p className="text-sm text-text-secondary">Select 2–20 events sharing one company limit. Configure before registration opens. Each event can belong to one shared quota.</p>
    {error && (ready ? <ToastFeedback tone="error" message={error} /> : <Alert tone="error">{error}</Alert>)}
    <div className="flex flex-wrap gap-2">{quotas.map((quota) => <Button key={quota.quotaId} variant="secondary" disabled={busy} onClick={() => { setQuotaId(quota.quotaId); setSelected(quota.eventIds); setMaximum(String(quota.maximum)) }}>{quota.quotaId} · {quota.maximum} entries</Button>)}</div>
    <label className="block text-sm">Quota code<input value={quotaId} disabled={busy} onChange={(e) => setQuotaId(e.target.value)} className="block w-full rounded-xl border border-border bg-surface p-2" /></label>
    <label className="block text-sm">Combined maximum per company<input value={maximum} type="number" min="1" disabled={busy} onChange={(e) => setMaximum(e.target.value)} className="block w-full rounded-xl border border-border bg-surface p-2" /></label>
    <div className="max-h-72 overflow-auto">{events.map((event) => <label key={event.id} className="flex items-center gap-2 p-2 text-sm"><input type="checkbox" disabled={busy || quotas.some((quota) => quota.quotaId !== quotaId && quota.eventIds.includes(event.id))} checked={selected.includes(event.id)} onChange={(e) => setSelected((items) => e.target.checked ? [...items, event.id] : items.filter((id) => id !== event.id))} />{event.name} · {event.code}</label>)}</div>
    <Button disabled={!ready || busy || selected.length < 2 || selected.length > 20} onClick={() => void save()}>Save shared quota</Button>
  </Panel>
}
