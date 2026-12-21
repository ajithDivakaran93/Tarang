import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useEffect, useState, type FormEvent } from 'react'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { FormField } from '@/shared/ui/FormField'
import { TextInput } from '@/shared/ui/TextInput'
import { validateTarangIdPolicy } from '@/features/membership/services/membershipValidation'
import { getIdentityConfiguration, saveIdentityConfiguration, type IdentityConfiguration } from '../services/identityConfigurationService'

export function TarangIdConfiguration({ editionId }: { editionId: string }) {
  const [config, setConfig] = useState<IdentityConfiguration | null>(null)
  const [prefix, setPrefix] = useState('')
  const [padding, setPadding] = useState('5')
  const [starting, setStarting] = useState('1')
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    let active = true
    void getIdentityConfiguration(editionId).then((result) => {
      if (!active) return
      setConfig(result)
      setPrefix(result.policy?.prefix ?? '')
      setPadding(String(result.policy?.sequencePadding ?? 5))
      setStarting(String(result.policy?.startingSequence ?? 1))
    }).catch(() => { if (active) setError('Unable to load Tarang ID configuration. Please retry.') })
    return () => { active = false }
  }, [editionId, revision])

  const policy = { editionId, prefix, sequencePadding: Number(padding), startingSequence: Number(starting) }
  const errors = validateTarangIdPolicy(policy)
  const valid = Object.keys(errors).length === 0
  const disabled = busy || !config || config.locked

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!valid || disabled) return
    setBusy(true); setError(''); setSuccess(false)
    try {
      setConfig(await saveIdentityConfiguration(policy))
      setSuccess(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save configuration.')
      setConfig(null)
      setRevision((value) => value + 1)
    } finally { setBusy(false) }
  }

  return <div className="space-y-3 pt-2">
    
    {error && (config ? <ToastFeedback tone="error" message={error} /> : <Alert tone="error">{error}</Alert>)}
    {!config && <Button variant="secondary" disabled={busy} onClick={() => { setError(''); setRevision((value) => value + 1) }}>Reload configuration</Button>}
    {config?.locked && <div className="space-y-3"><p className="text-xs font-semibold text-text-secondary">Locked · registration opened or IDs allocated</p>{config.policy ? <><div className="rounded-lg bg-background p-3"><p className="text-xs text-text-secondary">First ID format preview (not next ID)</p><p className="break-all font-mono text-xl font-bold text-primary">{valid ? prefix + '-' + String(policy.startingSequence).padStart(policy.sequencePadding, '0') : 'Unavailable'}</p></div><dl className="grid grid-cols-3 gap-2 text-sm">{[['Prefix', prefix], ['Digits', padding], ['Starting sequence', starting]].map(([label,value]) => <div key={label}><dt className="text-xs text-text-secondary">{label}</dt><dd className="font-semibold">{value}</dd></div>)}</dl></> : <Alert tone="info">No saved configuration.</Alert>}</div>}
    {config && !config.locked && <form className="space-y-5" onSubmit={(event) => void save(event)}>
      {!config.policy && <Alert tone="info">Set the ID format before registration opens.</Alert>}
      <div className="grid gap-5 md:grid-cols-3">
        <FormField htmlFor="tarang-id-prefix" label="Prefix" error={errors.prefix}><TextInput id="tarang-id-prefix" value={prefix} maxLength={24} disabled={disabled} onChange={(event) => { setPrefix(event.target.value.toUpperCase()); setSuccess(false) }} placeholder="TRG27" /></FormField>
        <FormField htmlFor="tarang-id-padding" label="Number of digits" error={errors.sequencePadding}><TextInput id="tarang-id-padding" type="number" min={1} max={12} step={1} value={padding} disabled={disabled} onChange={(event) => { setPadding(event.target.value); setSuccess(false) }} /></FormField>
        <FormField htmlFor="tarang-id-start" label="Starting sequence" error={errors.startingSequence}><TextInput id="tarang-id-start" type="number" min={1} step={1} value={starting} disabled={disabled} onChange={(event) => { setStarting(event.target.value); setSuccess(false) }} /></FormField>
      </div>
      <div className="rounded-xl border border-border p-4"><p className="text-sm text-text-secondary">First ID format preview (not the next allocated ID)</p><p className="mt-2 break-all font-mono text-xl font-bold text-primary">{valid ? prefix + '-' + String(policy.startingSequence).padStart(policy.sequencePadding, '0') : 'Enter a valid configuration'}</p></div>
      {success && <ToastFeedback tone="success" message="Tarang ID configuration saved." />}
      <Button type="submit" disabled={disabled || !valid} isLoading={busy}>Save Tarang ID configuration</Button>
    </form>}
  </div>
}
