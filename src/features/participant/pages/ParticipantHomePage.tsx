import { claimMyHrRegistrations } from '@/features/auth/services/hrClaimService'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { discoverDashboardEditions } from '../services/dashboardEditionDiscovery'
import { membershipService } from '@/features/membership/services/membershipServiceInstance'
import { eventRegistrationService } from '@/features/registrations/services/eventRegistrationServiceInstance'
import { eventService } from '@/features/events/services/eventServiceInstance'
import { getGroupRoster } from '@/features/registrations/services/groupRosterService'
import { RegistrationStatusBadge } from '@/features/registrations/components/RegistrationStatusBadge'
import { buildParticipantDashboard } from '../services/participantDashboard'
import type { Edition } from '@/features/editions/types/edition'
import type { EditionMembership } from '@/features/membership/types/membership'
import type { EventRegistration } from '@/features/registrations/types/eventRegistration'
import type { FestivalEvent } from '@/features/events/types/event'
import { Button } from '@/shared/ui/Button'
import { Panel } from '@/shared/ui/Panel'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'

const money = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'})
const date = new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})
const primary = 'inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover'
const secondary = 'inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline'

export function ParticipantHomePage() {
  const { session, logout } = useAuth()
  if (session.status !== 'AUTHENTICATED') return null
  return <Dashboard key={session.firebaseUser.uid} uid={session.firebaseUser.uid} name={session.globalUser.fullName} mobile={session.globalUser.mobileE164} email={session.globalUser.email} onLogout={() => void logout()}/>
}

function Dashboard({uid,name,mobile,email,onLogout}:{uid:string;name:string;mobile:string;email:string|null;onLogout:()=>void}) {
  const [params,setParams] = useSearchParams()
  const selected = params.get('edition') ?? ''
  const [editions,setEditions] = useState<Edition[]>([])
  const [discovery,setDiscovery] = useState<'loading'|'ready'|'error'>('loading')
  const [refresh,setRefresh] = useState(0)
  const [testDiscoveryUnavailable,setTestDiscoveryUnavailable] = useState(false)
  const [now,setNow] = useState(()=>new Date())
  useEffect(()=>{
    let active=true
    setDiscovery('loading')
    setEditions([])
    setTestDiscoveryUnavailable(false)
    void discoverDashboardEditions().then(result=>{
      if(active){setEditions(result.editions);setTestDiscoveryUnavailable(result.testDiscoveryUnavailable);setDiscovery('ready')}
    }).catch(()=>{if(active)setDiscovery('error')})
    return ()=>{active=false}
  },[refresh])
  useEffect(()=>{const timer=window.setInterval(()=>setNow(new Date()),15000);return ()=>window.clearInterval(timer)},[])
  const edition=editions.find(e=>e.id===selected) ?? (!selected ? editions.find(e=>e.status==='REGISTRATION_OPEN') ?? editions.find(e=>e.isFeatured) ?? editions[0] : undefined)
  return <div className="space-y-6">
    <header className="rounded-panel bg-public-purple p-6 text-white sm:p-8">
      <p className="text-xs font-bold uppercase tracking-widest text-festival-cyan">Participant dashboard</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Welcome, {name}</h1>
      <p className="mt-2 text-sm text-white/80">Your festival journey, all in one place.</p>
    </header>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">Festival edition
        <select className="min-h-11 max-w-full rounded-lg border border-border bg-surface px-3" value={edition?.id ?? ''} onChange={e=>setParams({edition:e.target.value})}>
          {!edition && <option value="">Select edition</option>}
          {editions.map(e=><option key={e.id} value={e.id}>{e.name}{e.isTest?' (Test)':''}</option>)}
        </select>
      </label>
      <Button variant="secondary" onClick={()=>setRefresh(n=>n+1)}>Refresh</Button>
    </div>
    {testDiscoveryUnavailable && <Alert tone="info">Private test editions could not be loaded. Refresh to retry.</Alert>}
    {discovery==='loading' ? <LoadingIndicator label="Loading editions"/> : discovery==='error' ? <Alert tone="error">Unable to load editions. Please refresh.</Alert> : edition ? <EditionDashboard key={uid+':'+edition.id+':'+refresh} uid={uid} edition={edition} now={now}/> : <Panel className="p-6"><p>No accessible edition selected.</p><Link className={secondary} to="/editions">Explore editions →</Link></Panel>}
    <details className="rounded-xl border border-border bg-surface p-4"><summary className="min-h-11 cursor-pointer py-2 font-semibold">My profile</summary><p className="text-sm">{name} · {mobile}</p><p className="text-sm text-text-secondary">{email ?? 'Email not provided'}</p><Button className="mt-4" variant="secondary" onClick={onLogout}>Sign out</Button></details>
  </div>
}

function EditionDashboard({uid,edition,now}:{uid:string;edition:Edition;now:Date}){
  const [membership,setMembership]=useState<EditionMembership|null>(null)
  const [entries,setEntries]=useState<EventRegistration[]>([])
  const [events,setEvents]=useState<FestivalEvent[]>([])
  const [scheduleUnavailable,setScheduleUnavailable]=useState(false)
  const [claimWarning,setClaimWarning]=useState(false)
  const [state,setState]=useState<'loading'|'ready'|'error'>('loading')
  const [rosters,setRosters]=useState<Record<string,'incomplete'|'complete'|'unknown'|'legacy'>>({})
  useEffect(()=>{
    let active=true
    void (async()=>{
      const claim=await claimMyHrRegistrations().catch(()=>null)
      if(active)setClaimWarning(claim===null||claim.needsReview>0)
      const member=await membershipService.getOwnMembership(edition.id,uid)
      if(!active)return
      setMembership(member)
      if(!member){setState('ready');return}
      const [registrations,published]=await Promise.all([eventRegistrationService.listMine(edition.id),eventService.listPublished(edition.id).catch(()=>null)])
      if(!active)return
      setEntries(registrations);setEvents(published ?? []);setScheduleUnavailable(published === null);setState('ready')
      const groups=registrations.filter(e=>e.editionId===edition.id&&e.origin==='PARTICIPANT'&&e.type==='GROUP'&&e.initiatorUserId===uid&&['CONFIRMED','PENDING_PAYMENT'].includes(e.status))
      for(const group of groups){
        if(!active)return
        try { const roster=await getGroupRoster(edition.id,group.id);if(active)setRosters(old=>({...old,[group.id]:roster?(roster.complete?'complete':'incomplete'):'legacy'})) }
        catch {if(active)setRosters(old=>({...old,[group.id]:'unknown'}))}
      }
    })().catch(()=>{if(active)setState('error')})
    return ()=>{active=false}
  },[uid,edition.id])
  const base='/editions/'+encodeURIComponent(edition.id)
  const participant='/participant/editions/'+encodeURIComponent(edition.id)
  if(state==='loading')return <LoadingIndicator label="Loading your registrations"/>
  if(state==='error')return <Alert tone="error">Your edition details could not be loaded. Refresh to try again.</Alert>
  if(!membership)return <Panel className="space-y-3 p-6">{claimWarning&&<Alert tone="info">HR registration linking could not be completed. Refresh or contact Tarang support before joining.</Alert>}<h2 className="text-xl font-bold">Join {edition.name}</h2><p className="text-sm text-text-secondary">Complete your edition registration to manage your participation.</p><div className="flex flex-wrap gap-4"><Link className={primary} to={base+'/register'}>Join edition</Link><Link className={secondary} to={base+'/events'}>Explore events</Link></div></Panel>
  const data=buildParticipantDashboard(entries,events,edition.id,uid,now)
  const incomplete=data.active.filter(e=>rosters[e.id]==='incomplete')
  return <div className="space-y-6">
    {claimWarning&&<Alert tone="info">Some HR registration links may require review. Refresh or contact Tarang support.</Alert>}
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Tarang ID</p><p className="text-lg font-bold">{membership.tarangId}</p><p className="text-sm text-text-secondary">{membership.companyNameSnapshot}</p></div><Link className={primary} to={base+'/events'}>Explore Events →</Link></section>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[['Active registrations',String(data.active.length)],['Solo registrations',data.solo+' / 5'],['Group registrations',String(data.groups)],['Confirmed entries',String(data.confirmed.length)]].map(([label,value])=><Panel key={label} className="p-4"><p className="text-xs font-semibold text-text-secondary">{label}</p><p className="mt-2 text-2xl font-bold text-primary">{value}</p></Panel>)}
    </div>
    <section className="grid gap-4 lg:grid-cols-2">
      <Panel className="space-y-3 p-5"><h2 className="text-lg font-bold">Registration fees</h2><p className="text-2xl font-bold text-primary">{money.format(data.payable.totalAmountPaise/100)}</p><p className="text-sm text-text-secondary">{data.payable.entries.length} self-paid entries awaiting payment.</p>{data.earliestDeadline&&<p className="text-sm font-semibold text-warning">Next deadline: {date.format(data.earliestDeadline)} IST</p>}<p className="text-xs text-text-secondary">Online payment is not available yet.</p><Link className={secondary} to={participant+'/cart'}>Registration Summary →</Link></Panel>
      <Panel className="space-y-3 p-5"><h2 className="text-lg font-bold">Action required</h2>{!incomplete.length&&!data.invitations.length&&<p className="text-sm text-text-secondary">No pending member actions found.</p>}{incomplete.map(e=><Link key={e.id} className="flex min-h-11 items-center justify-between gap-2 border-b border-border text-sm" to={participant+'/registrations/'+e.id}><span>{e.eventNameSnapshot}</span><span className="font-semibold text-primary">Manage Members →</span></Link>)}{data.invitations.map(e=><Link key={e.id} className={secondary} to={participant+'/registrations/'+e.id}>{e.eventNameSnapshot} · Respond to invitation →</Link>)}{data.active.some(e=>e.type==='GROUP'&&e.origin==='PARTICIPANT'&&e.initiatorUserId===uid&&['CONFIRMED','PENDING_PAYMENT'].includes(e.status)&&(!rosters[e.id]||rosters[e.id]==='unknown'))&&<p className="text-xs text-text-secondary">Some group member details have not been checked.</p>}</Panel>
    </section>
    <Panel className="space-y-3 p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">My Registrations</h2><Link className={secondary} to={participant+'/events'}>View all →</Link></div>{!data.active.length&&<p className="text-sm text-text-secondary">No active registrations yet.</p>}{data.active.map(e=><Link key={e.id} to={participant+'/registrations/'+e.id} className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-t border-border py-3"><div><p className="font-semibold">{e.eventNameSnapshot}</p><p className="text-xs text-text-secondary">{e.type==='GROUP'?'Group':'Solo'}{rosters[e.id]==='incomplete'?' · Member details incomplete':rosters[e.id]==='complete'?' · Details complete, verification pending':''}</p></div><RegistrationStatusBadge status={e.status}/></Link>)}</Panel>
    <Panel className="space-y-3 p-5"><h2 className="text-lg font-bold">Upcoming confirmed events</h2>{scheduleUnavailable&&<p className="text-sm text-text-secondary">Schedule could not be loaded. Refresh to try again.</p>}{!scheduleUnavailable&&!data.upcoming.length&&<p className="text-sm text-text-secondary">No upcoming confirmed events with announced start times.</p>}{data.upcoming.map(e=><Link key={e.id} to={base+'/events/'+e.id} className="block min-h-11 border-t border-border py-3"><p className="font-semibold">{e.name}</p><p className="text-sm text-text-secondary">{date.format(e.startsAt!)} IST · {e.venue || 'Venue pending'}</p></Link>)}</Panel>
  </div>
}
