import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { editionService } from '@/features/editions/services/editionServiceInstance'
import type { Edition } from '@/features/editions/types/edition'
import { REGISTRATION_STATUSES, PAYMENT_STATUSES } from '@/features/registrations/types/eventRegistration'
import { RegistrationStatusBadge } from '@/features/registrations/components/RegistrationStatusBadge'
import { Button } from '@/shared/ui/Button'
import { Panel } from '@/shared/ui/Panel'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { loadAdminRegistrations, loadAdminRoster, type AdminRegistrationRow, type AdminRoster } from '../services/adminRegistrationService'
import { emptyFilters, filterRegistrations, registrationStats, registrationCsv, type RegistrationFilters } from '../services/adminRegistrationPresentation'

const money = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'})
const date = new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})
const label = (value:string)=>value.toLowerCase().replace(/_/g,' ').replace(/^./,c=>c.toUpperCase())
const field='min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm'
function downloadCsv(rows:AdminRegistrationRow[],edition:Edition){
  const url=URL.createObjectURL(new Blob(['\ufeff',registrationCsv(rows)],{type:'text/csv;charset=utf-8;'}))
  const link=document.createElement('a')
  link.href=url;link.download='tarang-registrations-'+edition.code.replace(/[^a-zA-Z0-9-]/g,'-')+'.csv'
  document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}

export function AdminRegistrationsPage(){
  const [params,setParams]=useSearchParams()
  const selected=params.get('edition')??''
  const [editions,setEditions]=useState<Edition[]>([])
  const [state,setState]=useState<'loading'|'ready'|'error'>('loading')
  useEffect(()=>{let active=true;void editionService.list().then(items=>{if(active){setEditions(items);setState('ready')}}).catch(()=>{if(active)setState('error')});return()=>{active=false}},[])
  const edition=editions.find(e=>e.id===selected)
  return <div className="space-y-5">
    <header><p className="text-xs font-bold uppercase tracking-widest text-primary">Edition operations</p><h1 className="mt-2 text-3xl font-bold">Registration management</h1><p className="mt-2 text-sm text-text-secondary">Review entries, payment status and group member details for a selected edition.</p></header>
    {state==='loading'?<LoadingIndicator label="Loading editions"/>:state==='error'?<Alert tone="error">Unable to load editions.</Alert>:<>
      <label className="block max-w-md text-sm font-semibold">Festival edition<select className={field+' mt-1'} value={selected} onChange={e=>setParams({edition:e.target.value})}><option value="">Select an edition</option>{editions.map(e=><option key={e.id} value={e.id}>{e.name}{e.isTest?' (Test)':''}</option>)}</select></label>
      {edition?<RegistrationDirectory key={edition.id} edition={edition}/>:<Panel className="p-6 text-sm text-text-secondary">Select an edition to view its registrations.</Panel>}
    </>}
  </div>
}
function RegistrationDirectory({edition}:{edition:Edition}){
  const [rows,setRows]=useState<AdminRegistrationRow[]>([])
  const [state,setState]=useState<'loading'|'ready'|'error'>('loading')
  const [refresh,setRefresh]=useState(0)
  const [filters,setFilters]=useState<RegistrationFilters>(emptyFilters)
  const [page,setPage]=useState(0)
  const [detail,setDetail]=useState<AdminRegistrationRow|null>(null)
  useEffect(()=>{
    let active=true;setState('loading');setRows([]);setDetail(null);setPage(0)
    void loadAdminRegistrations(edition.id,()=>active).then(result=>{if(active){setRows(result);setState('ready')}}).catch(()=>{if(active)setState('error')})
    return()=>{active=false}
  },[edition.id,refresh])
  const visible=filterRegistrations(rows,filters)
  const stats=registrationStats(rows)
  const options=(key:'companyId'|'eventId',name:'companyName'|'eventName')=>[...new Map(rows.map(r=>[r[key],r[name]])).entries()].sort((a,b)=>a[1].localeCompare(b[1]))
  function change(key:keyof RegistrationFilters,value:string){setFilters(old=>({...old,[key]:value}));setPage(0);setDetail(null)}
  const filterSelect=(key:keyof RegistrationFilters,title:string,values:string[][])=><label className="block min-w-0 text-xs font-semibold">{title}<select className={field+' mt-1'} value={filters[key]} onChange={e=>change(key,e.target.value)}><option value="">All</option>{values.map(([value,text])=><option key={value} value={value}>{text}</option>)}</select></label>
  return <div className="space-y-5">
    {edition.isTest&&<Alert tone="info">Test edition — data is separate from the actual festival.</Alert>}
    <div className="flex flex-wrap gap-3"><Button variant="secondary" onClick={()=>setRefresh(n=>n+1)}>Refresh</Button><Link className="inline-flex min-h-11 items-center text-sm font-semibold text-primary" to={'/admin/editions/'+edition.id}>Edition settings →</Link><Link className="inline-flex min-h-11 items-center text-sm font-semibold text-primary" to={'/admin/editions/'+edition.id+'/events'}>Event settings →</Link></div>
    {state==='loading'?<LoadingIndicator label="Loading registration directory"/>:state==='error'?<Alert tone="error">Unable to load registrations. Confirm admin authorization and refresh.</Alert>:<>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">{[['All records',stats.total],['Active entries',stats.active],['Active solo',stats.solo],['Active group',stats.group],['Confirmed',stats.confirmed],['Awaiting payment',stats.pending]].map(([title,value])=><Panel key={title} className="p-4"><p className="text-xs font-semibold text-text-secondary">{title}</p><p className="mt-2 text-2xl font-bold text-primary">{value}</p></Panel>)}</div>
      <Panel className="space-y-3 p-4">
        <label className="block text-xs font-semibold">Search registrations<input className={field+' mt-1'} type="search" value={filters.search} onChange={e=>change('search',e.target.value)} placeholder="Participant, Tarang ID, company or event"/></label>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">{filterSelect('company','Company',options('companyId','companyName'))}{filterSelect('event','Event',options('eventId','eventName'))}{filterSelect('type','Entry type',[['INDIVIDUAL','Solo'],['GROUP','Group']])}{filterSelect('status','Registration status',REGISTRATION_STATUSES.map(v=>[v,label(v)]))}{filterSelect('payment','Payment status',PAYMENT_STATUSES.map(v=>[v,label(v)]))}</div>
        <div className="flex flex-wrap items-center justify-between gap-2"><p aria-live="polite" className="text-sm text-text-secondary">{visible.length} of {rows.length} records</p><div className="flex flex-wrap gap-2"><Button variant="ghost" onClick={()=>{setFilters(emptyFilters);setPage(0);setDetail(null)}}>Clear filters</Button><Button variant="secondary" disabled={!visible.length} onClick={()=>downloadCsv(visible,edition)}>Export CSV</Button></div></div>
      </Panel>
      <Panel className="overflow-hidden"><div className="overflow-x-auto"><table className="w-full min-w-[56rem] text-left text-sm"><thead className="border-b border-border bg-background text-xs text-text-secondary"><tr>{['Event / entry','Company','Coordinator / participant','Status','Payment / fee','Action'].map(t=><th key={t} scope="col" className="px-3 py-3">{t}</th>)}</tr></thead><tbody className="divide-y divide-border">{visible.slice(page*25,(page+1)*25).map(row=><tr key={row.id}><td className="px-3 py-3"><p className="font-semibold">{row.eventName}</p><p className="text-xs text-text-secondary">{row.type==='GROUP'?'Group':'Solo'} · {label(row.origin)}</p></td><td className="px-3 py-3">{row.companyName}</td><td className="px-3 py-3">{row.coordinatorName}<p className="text-xs text-text-secondary">{row.participants.map(p=>p.tarangId).join(', ')}</p></td><td className="px-3 py-3"><RegistrationStatusBadge status={row.status}/></td><td className="px-3 py-3">{money.format(row.amountPaise/100)}<p className="text-xs text-text-secondary">{label(row.paymentStatus)} · {label(row.paymentResponsibility)}</p></td><td className="px-3 py-3"><Button variant="ghost" onClick={()=>setDetail(row)}>View details</Button></td></tr>)}</tbody></table></div>{!visible.length&&<p className="p-6 text-center text-sm text-text-secondary">No matching registrations.</p>}<div className="flex flex-wrap items-center justify-between gap-2 border-t border-border p-3"><Button variant="secondary" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</Button><p className="text-sm">Page {page+1} of {Math.max(1,Math.ceil(visible.length/25))}</p><Button variant="secondary" disabled={(page+1)*25>=visible.length} onClick={()=>setPage(p=>p+1)}>Next</Button></div></Panel>
      {detail&&<RegistrationDetails key={detail.id} row={detail} close={()=>setDetail(null)}/>}
    </>}
  </div>
}
function RegistrationDetails({row,close}:{row:AdminRegistrationRow;close:()=>void}){
  const [roster,setRoster]=useState<AdminRoster|null>(null)
  const [state,setState]=useState<'loading'|'ready'|'error'>(row.type==='GROUP'?'loading':'ready')
  useEffect(()=>{if(row.type!=='GROUP')return;let active=true;void loadAdminRoster(row.editionId,row.id).then(result=>{if(active){setRoster(result);setState('ready')}}).catch(()=>{if(active)setState('error')});return()=>{active=false}},[row.editionId,row.id,row.type])
  return <Panel className="space-y-4 p-5"><div className="flex flex-wrap justify-between gap-2"><div><h2 className="text-xl font-bold">{row.eventName}</h2><p className="text-sm text-text-secondary">{row.companyName} · {row.coordinatorName}</p></div><Button variant="secondary" onClick={close}>Close details</Button></div><RegistrationStatusBadge status={row.status}/><p className="text-sm">Created: {date.format(new Date(row.createdAt))} IST{row.expiresAt?' · Expiry: '+date.format(new Date(row.expiresAt))+' IST':''}</p><h3 className="font-semibold">Registered account participants</h3>{row.participants.map((p,i)=><p key={i} className="text-sm">{p.name} · {p.tarangId}</p>)}{row.type==='GROUP'&&<><h3 className="font-semibold">Additional group members</h3>{state==='loading'&&<LoadingIndicator label="Loading private roster"/>}{state==='error'&&<Alert tone="error">Roster could not be loaded.</Alert>}{state==='ready'&&!roster&&<p className="text-sm text-text-secondary">No coordinator roster recorded (legacy or company entry).</p>}{roster&&<><p className="text-sm">{roster.members.length+1} listed · minimum {roster.minimum} · {roster.complete?'Details complete — verification pending':'Details incomplete'}</p>{roster.members.map((member,i)=><div key={i} className="rounded-lg border border-border p-3"><p className="font-semibold">{member.name}</p><p className="text-sm text-text-secondary">Employee: {member.employeeNumber} · Mobile: {member.mobile}</p></div>)}</>}</>}</Panel>
}
