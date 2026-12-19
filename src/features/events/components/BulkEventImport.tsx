import { useToast } from '@/shared/ui/toastContext'
import { useState } from 'react'
import { Button } from '@/shared/ui/Button'
import { Panel } from '@/shared/ui/Panel'
import { Alert } from '@/shared/ui/Alert'
import { EVENT_CSV_HEADER, parseEventCsv } from '../services/eventCsv'
import { bulkEvents, type EventImportMode, type EventImportResult } from '../services/bulkEventService'
import type { FestivalEventInput } from '../types/event'

export function BulkEventImport({ editionId, onImported, onBusyChange }: { editionId: string; onImported(): void; onBusyChange(value: boolean): void }) {
  const notify = useToast()
  const [mode, setMode] = useState<EventImportMode>('CREATE')
  const [rows, setRows] = useState<FestivalEventInput[]>([])
  const [results, setResults] = useState<EventImportResult[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [previewed, setPreviewed] = useState(false)
  const [confirmed, setConfirmed] = useState(false)

  async function load(file?: File) {
    setRows([]); setResults([]); setError(''); setPreviewed(false); setConfirmed(false)
    if (!file) return
    setBusy(true); onBusyChange(true)
    try {
      if (file.size > 2_000_000) throw new Error('CSV must be under 2 MB.')
      setRows(parseEventCsv(await file.text()))
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to read CSV.') }
    finally { setBusy(false); onBusyChange(false) }
  }

  async function run(preview: boolean) {
    if (busy || !rows.length || (!preview && (!previewed || !confirmed))) return
    setBusy(true); onBusyChange(true); setError(''); setPreviewed(false); setConfirmed(false)
    const seen = new Set<string>()
    const ready = new Set(results.filter((item) => (item.status === 'READY' || item.status === 'UPDATE_READY')).map((item) => item.index))
    const output: EventImportResult[] = preview ? [] : results.filter((item) => item.status !== 'READY' && item.status !== 'UPDATE_READY')
    const candidates = rows.flatMap((row, index) => {
      if (!preview && !ready.has(index)) return []
      if (seen.has(row.code)) { output.push({ index, status: 'DUPLICATE', message: 'Repeated event code in file.' }); return [] }
      seen.add(row.code)
      return [{ row, index }]
    })
    setResults([...output])
    try {
      for (let offset = 0; offset < candidates.length; offset += 20) {
        const batch = candidates.slice(offset, offset + 20)
        const response = await bulkEvents(editionId, batch.map(({ row }) => row), preview, mode, preview ? [] : batch.map(({ index }) => results.find((item) => item.index === index)?.version ?? ''))
        output.push(...response.map((item) => ({ ...item, index: batch[item.index].index })))
        setResults([...output].sort((a, b) => a.index - b.index))
      }
      setPreviewed(preview)
      notify(output.some(item => item.status === 'FAILED') ? 'warning' : 'info', preview ? 'CSV review complete. Check the row results.' : 'Import processing complete. Check the row results.')
    } catch { setError('Request interrupted. Some drafts may have been created. Preview again before retrying; existing codes are preserved.') }
    finally { setBusy(false); onBusyChange(false); if (!preview) onImported() }
  }

  function downloadTemplate() {
    const url = URL.createObjectURL(new Blob([EVENT_CSV_HEADER.join(',') + '\r\n'], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = 'tarang-event-import.csv'; link.click(); URL.revokeObjectURL(url)
  }

  const count = (status: EventImportResult['status']) => results.filter((item) => item.status === status).length
  return <Panel className="space-y-4 p-5">
    <h2 className="text-lg font-bold text-text-primary">Bulk import events</h2>
    <p className="text-sm text-text-secondary">Imports create or update drafts only in this edition. Blank optional values preserve existing values on update. Use the CSV UTF-8 template; fees in INR, dates in UTC ISO format, one judging criterion or prize (position | label | points) per line. Blank optional dates and limits are allowed in drafts. Review all details before publication.</p>
    <label className="block text-sm">Import mode <select value={mode} disabled={busy} onChange={(event) => { setMode(event.target.value as EventImportMode); setResults([]); setPreviewed(false); setConfirmed(false) }}><option value="CREATE">Create only</option><option value="UPDATE">Update existing drafts</option><option value="UPSERT">Create and update drafts</option></select></label>
    <Button variant="secondary" onClick={downloadTemplate} disabled={busy}>Download CSV template</Button>
    <div><label htmlFor="event-import-file" className="block text-sm font-semibold">Event CSV file</label><input id="event-import-file" type="file" accept=".csv,text/csv" disabled={busy} onChange={(event) => void load(event.target.files?.[0])} className="mt-2 block w-full text-sm" /></div>
    {error && <Alert tone="error">{error}</Alert>}
    {rows.length > 0 && <><p className="text-sm">{rows.length} rows loaded · {results.length} processed</p><Button disabled={busy} onClick={() => void run(true)}>Preview import</Button></>}
    {results.length > 0 && <><p className="text-sm">New: {count('READY')} · Updates: {count('UPDATE_READY')} · Updated: {count('UPDATED')} · Unchanged: {count('UNCHANGED')} · Skipped: {count('SKIPPED')} · Created: {count('CREATED')} · Existing: {count('EXISTS')} · Duplicate: {count('DUPLICATE')} · Failed: {count('FAILED')}</p><div className="max-h-96 overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Event / code</th><th className="p-2">Fee</th><th className="p-2">Result</th></tr></thead><tbody>{results.map((item) => <tr key={item.index} className="border-t border-border"><td className="p-2">{rows[item.index].name} · {rows[item.index].code}</td><td className="p-2">₹{rows[item.index].feeAmountPaise / 100}</td><td className="p-2">{item.status}: {item.message}{item.changes?.map((change) => <p key={change.field} className="break-all text-xs">{change.field}: {change.before} → {change.after}</p>)}</td></tr>)}</tbody></table></div></>}
    {previewed && (count('READY') + count('UPDATE_READY')) > 0 && <><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />I reviewed the CSV and confirm the displayed draft changes in this edition.</label><Button disabled={busy || !confirmed} onClick={() => void run(false)}>Apply {count('READY') + count('UPDATE_READY')} drafts</Button></>}
  </Panel>
}
