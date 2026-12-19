import { useState } from 'react'
import { Button } from '@/shared/ui/Button'
import { Alert } from '@/shared/ui/Alert'
import { normalizeGroupRoster, type GroupRosterMember } from '../types/groupRoster'

export function GroupRosterEditor({ members, onChange, minimum, maximum, disabled = false }: { members: GroupRosterMember[]; onChange: (members: GroupRosterMember[]) => void; minimum: number; maximum: number; disabled?: boolean }) {
  const [draft, setDraft] = useState<GroupRosterMember | null>(null)
  const [editing, setEditing] = useState<number | null>(null)
  const [error, setError] = useState('')
  function save() {
    if (!draft || disabled) return
    try {
      const next = editing === null ? [...members, draft] : members.map((member, index) => index === editing ? draft : member)
      if (next.length + 1 > maximum) throw new Error('Maximum group size reached.')
      onChange(normalizeGroupRoster(next)); setDraft(null); setEditing(null); setError('')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Invalid member details.') }
  }
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Group members</h3><span className="text-sm text-text-secondary">{members.length + 1} listed · minimum {minimum} · maximum {maximum}</span></div>
    <p className="text-sm text-text-secondary">You are included as coordinator. Additional member details can be supplied now or later.</p>
    {members.length === 0 && <p className="rounded-xl border border-border p-4 text-sm text-text-secondary">No additional members listed.</p>}
    {members.map((member, index) => <div key={index} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3"><div className="min-w-0 break-words"><p className="font-semibold">{member.name}</p><p className="text-xs text-text-secondary">{member.employeeNumber} · {member.mobile}</p></div>{!disabled && <div className="flex gap-2"><Button variant="secondary" onClick={() => { setDraft({...member}); setEditing(index); setError('') }}>Edit</Button><Button variant="ghost" onClick={() => { onChange(members.filter((_, i) => i !== index)); setDraft(null); setEditing(null) }}>Remove</Button></div>}</div>)}
    {draft && !disabled ? <div className="space-y-3 rounded-xl border border-border bg-background p-4">
      <label className="block text-sm font-semibold">Participant name<input className="mt-1 min-h-11 w-full rounded-lg border border-border bg-surface px-3" value={draft.name} maxLength={120} onChange={e => setDraft({...draft, name:e.target.value})}/></label>
      <label className="block text-sm font-semibold">Employee number<input className="mt-1 min-h-11 w-full rounded-lg border border-border bg-surface px-3" value={draft.employeeNumber} maxLength={60} onChange={e => setDraft({...draft, employeeNumber:e.target.value})}/></label>
      <label className="block text-sm font-semibold">Mobile number<input type="tel" className="mt-1 min-h-11 w-full rounded-lg border border-border bg-surface px-3" value={draft.mobile} onChange={e => setDraft({...draft, mobile:e.target.value})}/></label>
      <p className="text-xs text-text-secondary">Only add colleagues from your company who have agreed to share these details for festival registration.</p>
      <div className="flex flex-wrap gap-2"><Button className="flex-1 sm:flex-none" onClick={save}>Save Member</Button><Button className="flex-1 sm:flex-none" variant="ghost" onClick={() => {setDraft(null);setEditing(null);setError('')}}>Cancel</Button></div>
    </div> : !disabled && <Button className="w-full sm:w-auto" variant="secondary" disabled={members.length + 1 >= maximum} onClick={() => {setDraft({name:'',employeeNumber:'',mobile:''});setEditing(null);setError('')}}>+ Add Group Member</Button>}
    {error && <Alert tone="error">{error}</Alert>}
  </div>
}
