import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useEffect, useState } from 'react'
import { Panel } from '@/shared/ui/Panel'
import { Button } from '@/shared/ui/Button'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { GroupRosterEditor } from './GroupRosterEditor'
import { getGroupRoster, updateGroupRoster } from '../services/groupRosterService'
import type { GroupRoster, GroupRosterMember } from '../types/groupRoster'

export function ManageGroupRoster({ editionId, registrationId }: { editionId: string; registrationId: string }) {
  const [roster,setRoster] = useState<GroupRoster | null>(null)
  const [members,setMembers] = useState<GroupRosterMember[]>([])
  const [loading,setLoading] = useState(true)
  const [saving,setSaving] = useState(false)
  const [error,setError] = useState('')
  const [message,setMessage] = useState('')
  const [revision,setRevision] = useState(0)
  useEffect(() => {
    let active = true
    setLoading(true); setError(''); setMessage(''); setRoster(null); setMembers([])
    void getGroupRoster(editionId,registrationId).then(result => {
      if (active) {setRoster(result);setMembers(result?.members ?? [])}
    }).catch(() => {if(active)setError('Unable to load group member details.')}).finally(() => {if(active)setLoading(false)})
    return () => {active=false}
  },[editionId,registrationId,revision])
  async function save() {
    if(!roster?.editable || saving) return
    setSaving(true);setError('');setMessage('')
    try {
      const result = await updateGroupRoster(editionId,registrationId,members,roster.revision)
      setRoster(result);setMembers(result.members);setMessage('Group member details saved.')
    } catch {setError('Unable to save. Check the member details or reload if the roster has changed.')}
    finally {setSaving(false)}
  }
  if(loading) return <LoadingIndicator label="Loading group members"/>
  if(!roster && !error) return null
  return <Panel className="participant-accent-line space-y-4 p-4 sm:p-7">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold">Manage Members</h2>{roster && <span className="text-sm font-semibold text-text-secondary">{roster.complete ? 'Details complete' : 'Details incomplete'}</span>}</div>
    {error && (roster ? <ToastFeedback tone="error" message={error} /> : <Alert tone="error">{error}</Alert>)}
    {roster && <><p className="text-sm text-text-secondary">Member details do not block registration or fee review.</p><GroupRosterEditor members={members} onChange={setMembers} minimum={roster.minParticipants} maximum={roster.maxParticipants} disabled={!roster.editable || saving}/>
      {!roster.editable && <p className="text-sm text-text-secondary">Member details are read-only because the registration or editing window has closed.</p>}
      {roster.editable && <Button className="w-full sm:w-auto" disabled={saving || JSON.stringify(members) === JSON.stringify(roster.members)} isLoading={saving} onClick={() => void save()}>Save Group Details</Button>}
    </>}
    {message && <ToastFeedback tone="success" message={message} />}
    <Button className="w-full sm:w-auto" variant="ghost" disabled={saving} onClick={() => setRevision(n=>n+1)}>Reload saved details</Button>
  </Panel>
}
