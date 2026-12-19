import { useToast } from '@/shared/ui/toastContext'
import { useState } from 'react'
import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Panel } from '@/shared/ui/Panel'
import { normalizeCompanyName } from '../services/companyValidation'
import { parseCompanyCsv } from '../services/companyCsv'
import type { CompanyInput } from '../types/company'

type Result = { index: number; status: 'READY' | 'EXISTS' | 'DUPLICATE' | 'FAILED' | 'CREATED'; message: string }

export function BulkCompanyImport({ onImported }: { onImported(): void }) {
  const notify = useToast()
  const [rows, setRows] = useState<CompanyInput[]>([])
  const [results, setResults] = useState<Result[]>([])
  const [previewed, setPreviewed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmed, setConfirmed] = useState(false)

  async function load(file: File | undefined) {
    setRows([]); setResults([]); setPreviewed(false); setConfirmed(false); setError('')
    if (!file) return
    setBusy(true)
    try {
      if (file.size > 2_000_000) throw new Error('CSV must be under 2 MB.')
      setRows(parseCompanyCsv(await file.text()))
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to read CSV.') }
    finally { setBusy(false) }
  }

  async function run(preview: boolean) {
    if (busy || !rows.length || (!preview && (!previewed || !confirmed))) return
    setBusy(true); setError(''); setConfirmed(false); setPreviewed(false)
    const output: Result[] = []
    const seen = new Set<string>()
    const candidates = rows.flatMap((row, index) => {
      if (!preview && results.find((result) => result.index === index)?.status !== 'READY') return []
      const key = normalizeCompanyName(row.name)
      if (seen.has(key)) { output.push({ index, status: 'DUPLICATE', message: 'Repeated name in file.' }); return [] }
      seen.add(key)
      return [{ row, index }]
    })
    if (!preview) output.push(...results.filter((result) => result.status !== 'READY'))
    setResults([...output])
    try {
      const call = httpsCallable<{ rows: CompanyInput[] }, { results: Result[] }>(functions, preview ? 'previewBulkCompanies' : 'importBulkCompanies', { timeout: 125000 })
      for (let offset = 0; offset < candidates.length; offset += 50) {
        const batch = candidates.slice(offset, offset + 50)
        const response = await call({ rows: batch.map(({ row }) => row) })
        if (response.data.results.length !== batch.length || new Set(response.data.results.map((result) => result.index)).size !== batch.length || response.data.results.some((result) => !Number.isInteger(result.index) || result.index < 0 || result.index >= batch.length)) throw new Error('Invalid server response.')
        output.push(...response.data.results.map((result) => ({ ...result, index: batch[result.index].index })))
        setResults([...output].sort((a, b) => a.index - b.index))
      }
      setPreviewed(preview)
      notify(output.some(item => item.status === 'FAILED') ? 'warning' : 'info', preview ? 'CSV review complete. Check the row results.' : 'Import processing complete. Check the row results.')
    } catch {
      setError('Request interrupted. Some rows may already have been imported. Preview again before retrying; existing names are preserved.')
    } finally { setBusy(false); if (!preview) onImported() }
  }

  const counts = (status: Result['status']) => results.filter((result) => result.status === status).length
  function downloadTemplate() {
    const url = URL.createObjectURL(new Blob(['name,shortName,website\r\n'], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = 'tarang-company-import.csv'; link.click(); URL.revokeObjectURL(url)
  }

  return <Panel className="space-y-4 p-5">
    <h2 className="text-lg font-bold text-text-primary">Bulk import companies</h2>
    <p className="text-sm text-text-secondary">Upload a reviewed CSV (Excel Save As CSV UTF-8). New companies become active; existing companies are never overwritten. Similar names and abbreviations require manual review.</p>
    <Button variant="secondary" disabled={busy} onClick={downloadTemplate}>Download CSV template</Button>
    <div><label htmlFor="bulk-company-file" className="block text-sm font-semibold">Company CSV file</label><input id="bulk-company-file" className="mt-2 block w-full text-sm" type="file" accept=".csv,text/csv" disabled={busy} onChange={(event) => void load(event.target.files?.[0])} /></div>
    {error && <Alert tone="error">{error}</Alert>}
    {rows.length > 0 && <><p className="text-sm">{rows.length} rows loaded. {results.length} processed.</p><Button disabled={busy} onClick={() => void run(true)}>Preview import</Button></>}
    {results.length > 0 && <><p className="text-sm">Ready: {counts('READY')} · Existing: {counts('EXISTS')} · Duplicates: {counts('DUPLICATE')} · Created: {counts('CREATED')} · Failed: {counts('FAILED')}</p>
      <div className="max-h-96 overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Company</th><th className="p-2">Status</th><th className="p-2">Details</th></tr></thead><tbody>{results.map((result) => <tr key={result.index} className="border-t border-border"><td className="p-2">{rows[result.index]?.name}</td><td className="p-2">{result.status}</td><td className="p-2">{result.message}</td></tr>)}</tbody></table></div></>}
    {previewed && counts('READY') > 0 && <><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />I reviewed the names, aliases and company eligibility.</label><Button disabled={busy || !confirmed} onClick={() => void run(false)}>Import {counts('READY')} new companies</Button></>}
  </Panel>
}
