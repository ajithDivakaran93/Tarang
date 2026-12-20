import { claimMyHrRegistrations } from '@/features/auth/services/hrClaimService'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { discoverDashboardEditions } from '../services/dashboardEditionDiscovery'
import { membershipService } from '@/features/membership/services/membershipServiceInstance'
import { eventRegistrationService } from '@/features/registrations/services/eventRegistrationServiceInstance'
import { eventService } from '@/features/events/services/eventServiceInstance'
import { getGroupRoster } from '@/features/registrations/services/groupRosterService'
import { ParticipantHero } from '../components/ParticipantHero'
import { ParticipantDashboardContent } from '../components/ParticipantDashboardContent'
import { buildParticipantDashboard } from '../services/participantDashboard'
import type { Edition } from '@/features/editions/types/edition'
import type { EditionMembership } from '@/features/membership/types/membership'
import type { EventRegistration } from '@/features/registrations/types/eventRegistration'
import type { FestivalEvent } from '@/features/events/types/event'
import { Button } from '@/shared/ui/Button'
import { Panel } from '@/shared/ui/Panel'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'

const primary = 'inline-flex min-h-11 items-center justify-center rounded-lg bg-action px-4 py-2 text-sm font-bold text-white hover:bg-action-hover'
const secondary = 'inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline'

export function ParticipantHomePage() {
  const { session, logout } = useAuth()
  if (session.status !== 'AUTHENTICATED') return null
  return <Dashboard key={session.firebaseUser.uid} uid={session.firebaseUser.uid} name={session.globalUser.fullName ?? 'Participant'} mobile={session.globalUser.mobileE164} email={session.globalUser.email} onLogout={() => void logout()}/>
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
  return <div className="space-y-4 sm:space-y-6">
    <ParticipantHero eyebrow="My dashboard" title={`Welcome, ${name}`} image="/media/tarang-stage.webp">
      <details className="rounded-lg border border-white/30 bg-public-deep/80 px-3"><summary className="min-h-11 cursor-pointer py-3 text-sm font-bold text-white">My profile</summary><div className="space-y-2 border-t border-white/20 py-3"><p className="break-words text-sm">{name} · {mobile}</p><p className="break-all text-sm text-white/90">{email ?? 'Email not provided'}</p><Button className="mt-2 w-full" variant="secondary" onClick={onLogout}>Sign out</Button></div></details>
    </ParticipantHero>
    <div className="flex flex-wrap items-end gap-2 sm:gap-3 lg:max-w-2xl">
      <label className="min-w-0 flex-1 text-sm font-semibold text-primary">Festival edition
        <select className="mt-1 block min-h-12 w-full rounded-lg border border-border bg-surface px-3 text-sm font-semibold text-text-primary" value={edition?.id ?? ''} onChange={e=>setParams({edition:e.target.value})}>
          {!edition && <option value="">Select edition</option>}
          {editions.map(e=><option key={e.id} value={e.id}>{e.name}{e.isTest?' (Test)':''}</option>)}
        </select>
      </label>
      <Button variant="secondary" onClick={()=>setRefresh(n=>n+1)}>Refresh</Button>
    </div>
    {testDiscoveryUnavailable && <Alert tone="info">Private test editions could not be loaded. Refresh to retry.</Alert>}
    {discovery==='loading' ? <LoadingIndicator label="Loading editions"/> : discovery==='error' ? <Alert tone="error">Unable to load editions. Please refresh.</Alert> : edition ? <EditionDashboard key={uid+':'+edition.id+':'+refresh} uid={uid} edition={edition} now={now}/> : <Panel className="p-5"><p>No accessible edition selected.</p><Link className={secondary} to="/editions">Explore editions</Link></Panel>}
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
  if(state==='loading')return <LoadingIndicator label="Loading your registrations"/>
  if(state==='error')return <Alert tone="error">Your edition details could not be loaded. Refresh to try again.</Alert>
  if(!membership)return <Panel className="space-y-3 p-6">{claimWarning&&<Alert tone="info">HR registration linking could not be completed. Refresh or contact Tarang support before joining.</Alert>}<h2 className="text-xl font-bold">Join {edition.name}</h2><p className="text-sm text-text-secondary">Complete your edition registration to manage your participation.</p><div className="flex flex-wrap gap-4"><Link className={primary} to={base+'/register'}>Join edition</Link><Link className={secondary} to={base+'/events'}>Explore events</Link></div></Panel>
  const data=buildParticipantDashboard(entries,events,edition.id,uid,now)
  return <div className="space-y-4">
    {claimWarning && <Alert tone="info">Some HR registration links may require review. Refresh or contact Tarang support.</Alert>}
    <ParticipantDashboardContent edition={edition} membership={membership} data={data} events={events} rosters={rosters} scheduleUnavailable={scheduleUnavailable} uid={uid} />
  </div>
}
