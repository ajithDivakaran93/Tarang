import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { HrRosterRegistrationPanel } from '../components/HrRosterRegistrationPanel'
import { EmployeeRosterPanel } from '../components/EmployeeRosterPanel'
import { isVisibleRegistration } from '@/features/registrations/services/registrationVisibility'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { appendCompanyEntries, scopeCompanyPortal, summarizeCompanyBatches } from '../services/hrWorkspace'
import { eventService } from '@/features/events/services/eventServiceInstance'
import type { FestivalEvent } from '@/features/events/types/event'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Panel } from '@/shared/ui/Panel'
import { StatusBadge } from '@/shared/ui/StatusBadge'
import { companyPortalService } from '../services/companyPortalServiceInstance'
import type { CompanyBatchItemInput, CompanyBatchPreview, CompanyDirectoryEmployee, CompanyDirectoryRegistration, CompanyPortalSnapshot } from '../types/companyPortal'

const formatCurrency = (amountPaise: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
}).format(amountPaise / 100)

export function CompanyDashboardPage() {
  const { editionId = '' } = useParams()
  const { session } = useAuth()
  if (session.status !== 'AUTHENTICATED') return null
  return <CompanyWorkspace key={session.firebaseUser.uid+':'+editionId} editionId={editionId}/>
}

function CompanyWorkspace({editionId}:{editionId:string}) {
  const [tab,setTab]=useState<'overview'|'employees'|'bulk'|'registrations'|'payments'>('overview')
  const [companyId,setCompanyId]=useState('')
  const [employeeSearch,setEmployeeSearch]=useState('')
  const [registrationFilter,setRegistrationFilter]=useState('')
  const [directory,setDirectory]=useState<{companyId:string; status:'loading'|'ready'|'error'; employees:CompanyDirectoryEmployee[]; registrations:CompanyDirectoryRegistration[]} | null>(null)
  const [eventSearch,setEventSearch]=useState('')
  const [snapshot, setSnapshot] = useState<CompanyPortalSnapshot | null>(null)
  const [events, setEvents] = useState<FestivalEvent[]>([])
  const [error, setError] = useState('')
  const [eventError, setEventError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState('')
  const [inviteLink, setInviteLink] = useState('')
  const [selectedEvent, setSelectedEvent] = useState('')
  const [selectedAssociates, setSelectedAssociates] = useState<string[]>([])
  const [draftItems, setDraftItems] = useState<CompanyBatchItemInput[]>([])
  const [preview, setPreview] = useState<CompanyBatchPreview | null>(null)
  const [requestKey, setRequestKey] = useState(() => `company-batch-${crypto.randomUUID()}`)
  const [editingBatchId, setEditingBatchId] = useState('')

  const refreshSequence = useRef(0)
  const refresh = useCallback(async () => {
    const sequence=++refreshSequence.current
    try {
      const portal = await companyPortalService.snapshot(editionId)
      if(sequence!==refreshSequence.current)return
      setSnapshot(portal)
      setError('')
      setEventError('')
      setEvents([])
      if (!portal.accounts.some(item => item.status === 'APPROVED' && item.role !== null)) return
      try {
        const published = await eventService.listPublished(editionId)
        if(sequence!==refreshSequence.current)return
        setEvents(published)
      } catch {
        if(sequence!==refreshSequence.current)return
        setEventError('Published events could not be loaded. Refresh before adding new entries; the rest of the workspace remains available.')
      }
    } catch {
      if(sequence!==refreshSequence.current)return
      setSnapshot(null)
      setInviteLink('')
      setEvents([])
      setEventError('')
      setError('Company workspace could not be loaded. Refresh to check your approved access. If the issue persists, contact Tarang support.')
    }
  }, [editionId])

  useEffect(() => { void refresh(); return ()=>{refreshSequence.current+=1} }, [refresh])

  const account = companyId ? snapshot?.accounts.find(item=>item.companyId===companyId) : snapshot?.accounts.find(item=>item.status==='APPROVED' && item.role!==null) ?? snapshot?.accounts[0]
  const authorizedCompanyId = account?.status === 'APPROVED' && account.role !== null ? account.companyId : ''
  useEffect(() => {
    if (!authorizedCompanyId || !snapshot) return
    let cancelled = false
    async function loadDirectory() {
      setDirectory({companyId:authorizedCompanyId,status:'loading',employees:[],registrations:[]})
      const loadKind = async (kind:'employees'|'registrations') => {
        const employees:CompanyDirectoryEmployee[]=[]
        const registrations:CompanyDirectoryRegistration[]=[]
        let cursor:string|null=null
        do {
          const page = await companyPortalService.listDirectory(editionId,authorizedCompanyId,kind,cursor)
          if (cancelled) return {employees:[],registrations:[]}
          employees.push(...page.employees)
          registrations.push(...page.registrations.filter(isVisibleRegistration))
          if (page.nextCursor !== null && page.nextCursor === cursor) throw new Error('Invalid directory cursor')
          cursor=page.nextCursor
        } while(cursor!==null)
        return {employees,registrations}
      }
      try {
        const [members,entries]=await Promise.all([loadKind('employees'),loadKind('registrations')])
        if(!cancelled)setDirectory({companyId:authorizedCompanyId,status:'ready',employees:members.employees,registrations:entries.registrations})
      } catch {
        if(!cancelled)setDirectory({companyId:authorizedCompanyId,status:'error',employees:[],registrations:[]})
      }
    }
    void loadDirectory()
    return ()=>{cancelled=true}
  },[editionId,authorizedCompanyId,snapshot])
  const currentDirectory = directory?.companyId === authorizedCompanyId ? directory : null
  const directoryReady = currentDirectory?.status === 'ready'
  const directoryMembers = currentDirectory?.status === 'ready' ? currentDirectory.employees : []
  const companyRegistrations = currentDirectory?.status === 'ready' ? currentDirectory.registrations : []
  const namesByTarangId = new Map(directoryMembers.map(member=>[member.tarangId,member.fullName]))
  const registrationEvents = [...new Map(companyRegistrations.map(row=>[row.eventId,row.eventName])).entries()].sort((a,b)=>a[1].localeCompare(b[1]))
  const displayedRegistrations = companyRegistrations.filter(row=>!registrationFilter||row.eventId===registrationFilter)
  const scoped = useMemo(()=>snapshot&&account ? scopeCompanyPortal(snapshot,account.companyId) : {associates:[],invitations:[],batches:[]},[snapshot,account])
  const verified = scoped.associates.filter(item=>item.status==='VERIFIED')
  const matches = (value:string,query:string)=>value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  const visibleEmployees = scoped.associates.filter(item=>matches(item.fullName+' '+item.tarangId,employeeSearch))
  const visibleDirectoryMembers = directoryMembers.filter(item=>matches(item.fullName+' '+item.tarangId,employeeSearch))
  const totals = summarizeCompanyBatches(scoped.batches,new Date())
  function switchCompany(id:string){if(draftItems.length&&!window.confirm('Discard unsaved changes and switch company?'))return;setCompanyId(id);setRegistrationFilter('');setDraftItems([]);setPreview(null);setEditingBatchId('');setSelectedAssociates([]);setSelectedEvent('');setInviteLink('');setNotice('');setError('');setRequestKey('company-batch-'+crypto.randomUUID());setTab('overview')}

  async function invite(type: 'ASSOCIATE' | 'REPRESENTATIVE') {
    if (!account) return
    setBusy(`invite-${type}`)
    try {
      const result = await companyPortalService.createInvitation(
        editionId,
        account.companyId,
        type,
        type === 'REPRESENTATIVE' ? 'HR' : null,
      )
      setInviteLink(`${window.location.origin}/company/invitations/${result.token}`)
      setNotice('Invitation created.')
      await refresh()
    } catch {
      setError('Invitation could not be created.')
    } finally {
      setBusy('')
    }
  }

  async function revokeInvitation(invitationId: string) {
    if (!account) return
    setBusy(`revoke-invite-${invitationId}`)
    try {
      await companyPortalService.revokeInvitation(editionId, account.companyId, invitationId)
      setInviteLink('')
      setNotice('Invitation revoked.')
      await refresh()
    } catch {
      setError('Invitation could not be revoked.')
    } finally {
      setBusy('')
    }
  }

  async function verify(userId: string, decision: 'VERIFY' | 'REVOKE') {
    if (!account) return
    setBusy(`associate-${userId}`)
    try {
      await companyPortalService.verifyAssociate(editionId, account.companyId, userId, decision)
      setNotice('Employee verification status updated.')
      await refresh()
    } catch {
      setError('Associate status could not be updated.')
    } finally {
      setBusy('')
    }
  }

  function batchInput() {
    return { editionId, companyId: account!.companyId, items: draftItems, idempotencyKey: requestKey }
  }

  function addEntry() {
    const currentEvent=events.find(item=>item.id===selectedEvent)
    if(!currentEvent){setError('Select an event.');return}
    if(selectedAssociates.some(id=>!verified.some(person=>person.userId===id))){setError('Select verified employees from this company.');return}
    try {
      setDraftItems(appendCompanyEntries(draftItems,currentEvent,selectedAssociates))
      setSelectedEvent('');setSelectedAssociates([]);setPreview(null);setError('')
    } catch(error){setError(error instanceof Error?error.message:'Unable to add entries.')}
  }

  async function validateBatch() {
    if (busy) return
    if (!account || draftItems.length === 0) {
      setError('Add at least one event entry.')
      return
    }
    setBusy('preview')
    try {
      setPreview(await companyPortalService.previewBatch(batchInput()))
      setError('')
    } catch {
      setError('Batch could not be validated.')
    } finally {
      setBusy('')
    }
  }

  async function saveBatch() {
    if (busy || !account || !preview || preview.items.some((item) => !item.valid)) return
    setBusy('save')
    try {
      if (editingBatchId) {
        await companyPortalService.updateBatch({
          editionId,
          companyId: account.companyId,
          batchId: editingBatchId,
          items: draftItems,
        })
      } else {
        await companyPortalService.createBatch(batchInput())
      }
      setPreview(null)
      setDraftItems([])
      setEditingBatchId('')
      setRequestKey(`company-batch-${crypto.randomUUID()}`)
      setTab('registrations')
      setNotice(editingBatchId ? 'Reviewed draft updated.' : 'Reviewed draft saved. Submit it only after checking every entry.')
      await refresh()
    } catch {
      setError('Batch draft could not be saved. Revalidate before retrying.')
    } finally {
      setBusy('')
    }
  }

  function editBatch(batch: CompanyPortalSnapshot['batches'][number]) {
    if (draftItems.length && !window.confirm('Replace the unsaved draft with this saved batch?')) return
    setSelectedEvent('');setSelectedAssociates([])
    setDraftItems(batch.items.map(({ eventId, participantUserIds }) => ({ eventId, participantUserIds })))
    setEditingBatchId(batch.id)
    setPreview(null)
    setTab('bulk')
    setNotice('Draft loaded into the builder. Validate it again before saving.')
  }

  async function submitBatch(batchId: string) {
    if (!account) return
    setBusy(`submit-${batchId}`)
    try {
      await companyPortalService.submitBatch(editionId, account.companyId, batchId)
      setNotice('Consent requests are now visible to every affected participant.')
      await refresh()
    } catch {
      setError('Batch submission failed because eligibility, limits, pricing, or capacity-related state changed.')
    } finally {
      setBusy('')
    }
  }

  async function prepareCheckout(batchId: string) {
    if (!account) return
    setBusy(`checkout-${batchId}`)
    try {
      const result = await companyPortalService.prepareCheckout(editionId, account.companyId, batchId)
      setNotice(`Checkout-ready total: ${formatCurrency(result.totalAmountPaise)}. A payment gateway is not enabled, so no order or charge was created.`)
    } catch {
      setError('This batch is not ready for checkout or its hold expired.')
    } finally {
      setBusy('')
    }
  }

  if (error && !snapshot) return <div className="space-y-5"><Alert tone="error">{error}</Alert><Button onClick={()=>void refresh()}>Retry workspace</Button><Link className="block font-bold text-primary" to="/company">Company editions</Link></div>
  if (!snapshot) return <p role="status">Loading Company Portal…</p>
  if (!account || account.status !== 'APPROVED' || account.role === null) return <div className="space-y-5"><Alert tone="info">{account?.status === 'APPROVED' ? 'Company Account is approved, but your user has no active company role. Contact the Tarang administrator.' : account ? `Company Account status: ${account.status}. Admin approval is required.` : 'No Company Account request or assigned company role exists for your user.'}</Alert><Button onClick={()=>void refresh()}>Check access again</Button><Link className="block font-bold text-primary" to={`/company/editions/${editionId}/onboarding`}>Open onboarding</Link></div>

  return (
    <div className="space-y-5 sm:space-y-6">
      <header className="rounded-panel bg-public-purple p-6 text-white sm:p-8"><p className="text-xs font-bold uppercase tracking-widest text-festival-cyan">Company / HR workspace</p><h1 className="mt-2 text-3xl font-bold">{account.companyName}</h1><p className="mt-2 text-sm text-white/80">Approved company account · {account.role?.replace('_',' ')}</p></header>
      <div className="flex flex-wrap items-center justify-between gap-3"><Link className="inline-flex min-h-11 items-center text-sm font-semibold text-primary" to="/company">Company editions</Link>{snapshot.accounts.filter(a=>a.status==='APPROVED' && a.role!==null).length>1&&<label className="text-sm font-semibold">Company <select disabled={Boolean(busy)} className="min-h-11 max-w-full rounded-lg border border-border bg-surface px-3" value={account.companyId} onChange={e=>switchCompany(e.target.value)}>{snapshot.accounts.filter(a=>a.status==='APPROVED' && a.role!==null).map(a=><option key={a.companyId} value={a.companyId}>{a.companyName}</option>)}</select></label>}<Button variant="secondary" disabled={Boolean(busy)} onClick={()=>void refresh()}>Refresh</Button></div>
      <nav aria-label="Company workspace sections" className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-surface p-2 sm:grid-cols-5 sm:gap-2">{([['overview','Overview'],['employees','Employees'],['bulk','Bulk Registration'],['registrations','Registrations'],['payments','Payments']] as const).map(([id,name])=><button key={id} type="button" aria-pressed={tab===id} disabled={Boolean(busy)} onClick={()=>{setTab(id);setError('');setNotice('')}} className={'min-h-12 min-w-0 rounded-lg px-2 py-2 text-sm font-semibold text-center '+(tab===id?'bg-primary text-text-on-primary':'text-text-secondary hover:bg-background')}>{name}</button>)}</nav>
      {tab==='overview'&&<><div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(19rem,24rem)] xl:items-start"><div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-3">{[['Company participants',directoryReady?directoryMembers.length:'—'],['Event registrations',directoryReady?companyRegistrations.length:'—'],['Verified employees',verified.length],['Draft batches',totals.drafts],['Awaiting consent',totals.awaitingConsent],['Confirmed event entries',directoryReady?companyRegistrations.filter(row=>row.status==='CONFIRMED').length:'—'],['Payment-ready batches',totals.readyCount]].map(([name,value])=><Panel key={name} className="p-4"><p className="text-xs font-semibold text-text-secondary">{name}</p><p className="mt-2 text-2xl font-bold text-primary">{value}</p></Panel>)}</div><Panel className="min-w-0 space-y-3 p-5 xl:p-6"><h2 className="text-lg font-bold">Consolidated fees ready for payment</h2><p className="text-3xl font-bold text-primary">{formatCurrency(totals.readyFees)}</p><p className="text-sm text-text-secondary">Only unexpired, payment-ready HR batches in the loaded workspace are included.</p><Button onClick={()=>setTab('payments')}>Review fees</Button><p className="text-xs text-text-secondary">Event counts include direct and company-origin entries. HR draft and payment totals remain separate and do not include participant-paid fees.</p></Panel></div></>}
      {currentDirectory?.status==='error' && <Alert tone="error">Company participant and registration data could not be loaded. Refresh to try again.</Alert>}
      {eventError && <Alert tone="info">{eventError}</Alert>}
      {error && <ToastFeedback tone="error" message={error} />}
      {notice && <ToastFeedback tone="success" message={notice} />}
      {tab==='employees'&&<EmployeeRosterPanel key={editionId+':'+account.companyId} editionId={editionId} companyId={account.companyId} members={directoryMembers}/>}
      <div hidden={tab!=='employees'}>
        <Panel className="p-4 sm:p-6">
          <h2 className="text-xl font-bold text-primary">Employees & representatives</h2>
          <p className="mt-2 text-sm text-text-secondary">Links are private, single-use and expire after seven days. Recipients must authenticate and match the company.</p>
          <div className="mt-5 flex flex-wrap gap-3"><Button onClick={() => void invite('ASSOCIATE')} isLoading={busy === 'invite-ASSOCIATE'} disabled={Boolean(busy)}>Invite employee</Button>{account.role === 'COMPANY_ADMIN' && <Button variant="secondary" disabled={Boolean(busy)} onClick={() => void invite('REPRESENTATIVE')}>Invite HR representative</Button>}</div>
          {inviteLink && <div className="mt-4"><label className="text-sm font-semibold" htmlFor="invite-link">Copy this link securely</label><input id="invite-link" readOnly value={inviteLink} className="mt-2 min-h-12 w-full rounded-xl border border-border bg-background px-4" /></div>}
          <div className="mt-4 space-y-2">{scoped.invitations.filter((item) => item.status === 'ACTIVE').map((invitation) => <div key={invitation.id} className="flex items-center justify-between gap-3 rounded-xl bg-background p-3 text-sm"><span>{invitation.type.replace('_', ' ')} · expires {new Date(invitation.expiresAt).toLocaleDateString('en-IN')}</span><Button variant="ghost" disabled={Boolean(busy)} onClick={() => void revokeInvitation(invitation.id)}>Revoke</Button></div>)}</div>
          <label className="mt-5 block text-sm font-semibold">Search employees<input className="mt-2 min-h-11 w-full rounded-lg border border-border bg-surface px-3" type="search" value={employeeSearch} onChange={e=>setEmployeeSearch(e.target.value)} placeholder="Name or Tarang ID"/></label><div className="mt-5 space-y-3"><h3 className="font-bold text-primary">Company participants</h3><p className="text-sm text-text-secondary">People who selected this company when joining this edition. Listing here does not grant HR verification.</p>
          {!directoryReady ? <p role="status" className="text-sm text-text-secondary">{currentDirectory?.status==='error'?'Directory unavailable.':'Loading company participants…'}</p> : visibleDirectoryMembers.length===0 ? <p className="text-sm text-text-secondary">No matching company participants.</p> : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{visibleDirectoryMembers.map(member=><div key={member.userId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4"><div><p className="font-bold">{member.fullName}</p><p className="text-sm text-text-secondary">{member.tarangId}</p></div><StatusBadge>{scoped.associates.find(item=>item.userId===member.userId)?.status.replaceAll('_',' ')??'Company linked'}</StatusBadge></div>)}</div>}</div>
          <h3 className="mt-6 font-bold text-primary">HR associate verification</h3><div className="mt-6 space-y-3">{!visibleEmployees.length&&<p className="text-sm text-text-secondary">No matching linked employees.</p>}{visibleEmployees.map((associate) => <div key={associate.userId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4"><div><p className="font-bold">{associate.fullName}</p><p className="text-sm text-text-secondary">{associate.tarangId}</p></div><div className="flex flex-wrap items-center gap-2"><StatusBadge>{associate.status.replaceAll('_', ' ')}</StatusBadge>{associate.status === 'PENDING_VERIFICATION' && <Button variant="secondary" disabled={Boolean(busy)} onClick={() => void verify(associate.userId, 'VERIFY')}>Verify</Button>}{associate.status === 'VERIFIED' && <Button variant="ghost" disabled={Boolean(busy)} onClick={() => void verify(associate.userId, 'REVOKE')}>Revoke</Button>}</div></div>)}</div>
        </Panel></div>
        {tab==='bulk'&&<HrRosterRegistrationPanel key={editionId+':'+account.companyId} editionId={editionId} companyId={account.companyId} events={events} onSubmitted={()=>void refresh()}/>}
        <div hidden={tab!=='bulk'}><Panel className="p-6">
          <h2 className="text-xl font-bold text-primary">Bulk registration builder</h2>
          <p className="mt-2 text-sm text-text-secondary">Select several verified employees for a solo event to create one entry per employee. For a group event, selection creates one group entry. A group fee is charged only once.</p>
          {editingBatchId && <div className="mt-4"><Alert tone="info">Editing an existing draft. Submitted batches cannot be edited.</Alert></div>}
          <label className="mt-5 block text-sm font-semibold" htmlFor="batch-event">Published event</label>
          <select disabled={Boolean(busy)} id="batch-event" value={selectedEvent} onChange={(event) => { setSelectedEvent(event.target.value); setSelectedAssociates([]); setPreview(null) }} className="mt-2 min-h-12 w-full rounded-xl border border-border bg-surface px-4"><option value="">Choose event</option>{events.map((event) => <option key={event.id} value={event.id}>{event.name} · {event.type}</option>)}</select>
          <label className="mt-5 block text-sm font-semibold">Find verified employees<input disabled={Boolean(busy)} className="mt-2 min-h-11 w-full rounded-lg border border-border bg-surface px-3" type="search" value={eventSearch} onChange={e=>setEventSearch(e.target.value)} placeholder="Name or Tarang ID"/></label><fieldset disabled={Boolean(busy)} className="mt-5"><legend className="text-sm font-semibold">Verified employees · {selectedAssociates.length} selected</legend><div className="mt-2 max-h-56 space-y-2 overflow-auto">{verified.filter(associate=>matches(associate.fullName+' '+associate.tarangId,eventSearch)).map((associate) => <label key={associate.userId} className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-3"><input type="checkbox" checked={selectedAssociates.includes(associate.userId)} onChange={(event) => setSelectedAssociates((current) => event.target.checked ? [...current, associate.userId] : current.filter((item) => item !== associate.userId))} /><span>{associate.fullName} · {associate.tarangId}</span></label>)}</div></fieldset>
          <Button className="mt-4" variant="secondary" disabled={Boolean(busy)} onClick={addEntry}>Add to draft</Button>
          {draftItems.length > 0 && <div className="mt-5 space-y-2"><p className="font-semibold">Registration draft · {draftItems.length}/10 entries</p>{draftItems.map((item, index) => <div key={`${item.eventId}-${index}`} className="flex items-center justify-between rounded-xl bg-background p-3 text-sm"><span>{events.find((event) => event.id === item.eventId)?.name ?? item.eventId} · {item.participantUserIds.length} participant{item.participantUserIds.length === 1 ? '' : 's'}<br/><span className="text-xs text-text-secondary">{item.participantUserIds.map(id=>verified.find(person=>person.userId===id)?.fullName??'Unavailable employee').join(', ')}</span></span><Button variant="ghost" disabled={Boolean(busy)} onClick={() => { setDraftItems((items) => items.filter((_, itemIndex) => itemIndex !== index)); setPreview(null) }}>Remove</Button></div>)}</div>}
          <Button className="mt-5" variant="secondary" isLoading={busy === 'preview'} disabled={Boolean(busy)} onClick={() => void validateBatch()}>Validate batch</Button>
          {preview && <div className="mt-5 rounded-xl bg-background p-4"><p className="font-bold">Trusted total: {formatCurrency(preview.totalAmountPaise)}</p>{preview.items.map((item) => <p key={item.index} className={`mt-2 text-sm ${item.valid ? 'text-success' : 'text-error'}`}>{item.valid ? 'Entry is valid.' : item.message}</p>)}<Button className="mt-4" disabled={preview.items.some((item) => !item.valid) || Boolean(busy)} isLoading={busy === 'save'} onClick={() => void saveBatch()}>{editingBatchId ? 'Update reviewed draft' : 'Save reviewed draft'}</Button></div>}
        </Panel>
      </div>
      {tab==='registrations'&&<Panel className="space-y-4 p-4 sm:p-6"><h2 className="text-xl font-bold text-primary">Company event registrations</h2><p className="text-sm text-text-secondary">Independent and HR-origin event entries for this edition. Draft batches are listed separately.</p>
        {!directoryReady?<p role="status">{currentDirectory?.status==='error'?'Registration directory unavailable.':'Loading company registrations…'}</p>:<>
          <label className="block text-sm font-semibold">Filter by event<select className="mt-2 min-h-11 w-full rounded-lg border border-border bg-surface px-3" value={registrationFilter} onChange={e=>setRegistrationFilter(e.target.value)}><option value="">All events</option>{registrationEvents.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
          <p className="text-sm text-text-secondary">{displayedRegistrations.length} event entries</p>
          {displayedRegistrations.length===0?<p>No matching event registrations.</p>:<div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">{displayedRegistrations.map(row=><div key={row.id} className="rounded-xl border border-border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-bold">{row.eventName}</p><p className="text-sm text-text-secondary">{row.type==='INDIVIDUAL'?'Individual':'Group'} · {row.origin==='PARTICIPANT'?'Independent registration':'HR registration'}</p></div><StatusBadge>{row.status.replaceAll('_',' ')}</StatusBadge></div><p className="mt-2 text-sm">{row.participantTarangIds.map((id,index)=>namesByTarangId.has(id)?namesByTarangId.get(id)+' · '+id:row.participantNames?.[index]?row.participantNames[index]+' · '+id:id).join(', ')}</p><p className="mt-2 text-sm text-text-secondary">{formatCurrency(row.amountPaise)} · Payment: {row.paymentStatus.replaceAll('_',' ')}</p></div>)}</div>}
        </>}
      </Panel>}
      <div hidden={tab!=='registrations'&&tab!=='payments'}><Panel className="p-6">
        <h2 className="text-xl font-bold text-primary">{tab==='payments'?'Consolidated payments':'HR registration batches'}</h2>{tab==='payments'&&<p className="mt-2 text-sm text-text-secondary">Ready for payment: {formatCurrency(totals.readyFees)}</p>}
        {scoped.batches.filter(b=>tab!=='payments'||['READY_FOR_PAYMENT','PENDING_PAYMENT','CONFIRMED'].includes(b.status)).length === 0 ? <p className="mt-3 text-text-secondary">No company batches yet.</p> : <div className="mt-4 grid gap-3 md:grid-cols-2">{scoped.batches.filter(b=>tab!=='payments'||['READY_FOR_PAYMENT','PENDING_PAYMENT','CONFIRMED'].includes(b.status)).map((batch) => <div key={batch.id} className="rounded-xl border border-border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-mono text-xs">{batch.id.slice(0, 16)}…</p><p className="mt-2 font-semibold">{batch.itemCount} entr{batch.itemCount === 1 ? 'y' : 'ies'} · {formatCurrency(batch.totalAmountPaise)}</p><p className="mt-1 text-sm text-text-secondary">{batch.registrationMode==='HR_ROSTER'?'HR authorized':`Consent: ${batch.consentAcceptedCount}/${batch.consentRequiredCount}`}{batch.failureReason ? ` · ${batch.failureReason.replaceAll('_', ' ')}` : ''}</p></div><StatusBadge>{batch.status.replaceAll('_', ' ')}</StatusBadge></div>{batch.expiresAt&&<p className="mt-2 text-xs text-text-secondary">Deadline: {new Date(batch.expiresAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p>}<details className="mt-3"><summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-primary">View batch entries</summary>{batch.items.map((item,index)=><div key={index} className="border-t border-border py-2 text-sm"><p className="font-semibold">{events.find(e=>e.id===item.eventId)?.name??item.eventId} · {formatCurrency(item.amountPaise)}</p><p className="text-text-secondary">{item.participantUserIds.map((id,personIndex)=>directoryMembers.find(member=>member.userId===id)?.fullName??scoped.associates.find(a=>a.userId===id)?.fullName??companyRegistrations.find(row=>row.id===batch.registrationIds[index])?.participantNames?.[personIndex]??'Employee unavailable').join(', ')}</p></div>)}</details><div className="mt-3 flex flex-wrap gap-2">{batch.status === 'DRAFT' && <><Button variant="secondary" disabled={Boolean(busy)} onClick={() => editBatch(batch)}>Edit draft</Button><Button isLoading={busy === `submit-${batch.id}`} disabled={Boolean(busy)} onClick={() => void submitBatch(batch.id)}>Submit for consent</Button></>}{batch.status === 'READY_FOR_PAYMENT' && <Button isLoading={busy === `checkout-${batch.id}`} disabled={Boolean(busy)} onClick={() => void prepareCheckout(batch.id)}>Prepare checkout</Button>}</div></div>)}</div>}
        <div className="mt-5"><Alert tone="info">Payment settlement remains disabled until a gateway is approved. Checkout preparation never marks a batch paid.</Alert></div>
      </Panel></div>
    </div>
  )
}
