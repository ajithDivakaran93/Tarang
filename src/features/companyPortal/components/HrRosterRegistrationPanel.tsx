import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useEffect,useState } from 'react'
import { Panel } from '@/shared/ui/Panel'
import { Button } from '@/shared/ui/Button'
import { Alert } from '@/shared/ui/Alert'
import type { FestivalEvent } from '@/features/events/types/event'
import type { EmployeeRosterRow } from '../types/employeeRoster'
import { employeeRosterService } from '../services/employeeRosterService'
import { submitHrRosterBatch,type HrRosterItem } from '../services/hrRosterRegistrationsService'

const money=(paise:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(paise/100)
const requestKey=()=>`hr-roster-${crypto.randomUUID()}`
export function HrRosterRegistrationPanel({editionId,companyId,events,onSubmitted}:{editionId:string;companyId:string;events:FestivalEvent[];onSubmitted:()=>void}){
  const [employees,setEmployees]=useState<EmployeeRosterRow[]>([])
  const [loading,setLoading]=useState(true)
  const [loadError,setLoadError]=useState('')
  const [error,setError]=useState('')
  const [eventId,setEventId]=useState('')
  const [search,setSearch]=useState('')
  const [selected,setSelected]=useState<string[]>([])
  const [items,setItems]=useState<HrRosterItem[]>([])
  const [key,setKey]=useState(requestKey)
  const [attested,setAttested]=useState(false)
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  useEffect(()=>{
    let active=true
    async function load(){
      try{const rows:EmployeeRosterRow[]=[];let cursor:string|null=null
        do{const page=await employeeRosterService.list(editionId,companyId,cursor);if(!active)return;rows.push(...page.employees);if(page.nextCursor!==null&&page.nextCursor===cursor)throw new Error('Invalid page');cursor=page.nextCursor}while(cursor!==null)
        if(active)setEmployees(rows)
      }catch{if(active)setLoadError('Employee roster could not be loaded. Refresh and try again.')}
      finally{if(active)setLoading(false)}
    }
    void load();return()=>{active=false}
  },[editionId,companyId])
  const event=events.find(item=>item.id===eventId)
  const total=items.reduce((sum,item)=>sum+(events.find(event=>event.id===item.eventId)?.feeAmountPaise??0),0)
  const complete=items.every(item=>events.some(event=>event.id===item.eventId))
  function add(){
    setError('');setNotice('')
    if(!event||!selected.length){setError('Select an event and employees.');return}
    if(event.type==='GROUP'&&(selected.length>50||selected.length<event.minParticipants||(event.maxParticipants!==null&&selected.length>event.maxParticipants))){setError('Selected group size does not meet event requirements.');return}
    const entries=event.type==='INDIVIDUAL'?selected.map(employeeId=>({eventId,employeeIds:[employeeId]})):[{eventId,employeeIds:selected}]
    const next=[...items,...entries]
    const pairs=next.flatMap(item=>item.employeeIds.map(employeeId=>item.eventId+':'+employeeId))
    if(next.length>10||pairs.length>100||new Set(pairs).size!==pairs.length){setError('Maximum 10 entries/100 participants; no duplicate employee/event pairs.');return}
    setItems(next);setSelected([]);setAttested(false);setKey(requestKey())
  }
  async function submit(){
    if(!attested||!items.length||!complete||busy)return
    setBusy(true);setError('');setNotice('')
    try{
      const result=await submitHrRosterBatch(editionId,companyId,items,key,total)
      if(result.status==='CONFIRMED')setNotice('HR registrations confirmed.')
      else if(result.status==='READY_FOR_PAYMENT'||result.status==='PENDING_PAYMENT')setNotice('HR registrations created; company payment is pending.')
      else setError('The previous batch is no longer available for payment. Review registrations before submitting again.')
      setItems([]);setSelected([]);setAttested(false);setKey(requestKey());onSubmitted()
    }catch(cause){setError(cause instanceof Error?cause.message:'Unable to register employees.')}
    finally{setBusy(false)}
  }
  return <Panel className="space-y-4 p-4 sm:p-6"><h2 className="text-xl font-bold text-primary">Register employees from roster</h2><p className="text-sm text-text-secondary">Register employees with or without an existing Tarang account. Individual events create one entry per employee; group events create one entry for the selected group. Model-required events use the existing consent workflow; restricted events require verified account eligibility.</p>
    {loading?<p role="status">Loading roster…</p>:loadError?<Alert tone="error">{loadError}</Alert>:<><label className="block text-sm font-semibold">Roster event<select disabled={busy} className="mt-1 min-h-11 w-full rounded-lg border border-border bg-surface px-3" value={eventId} onChange={e=>{setEventId(e.target.value);setSelected([])}}><option value="">Select event</option>{events.filter(item=>!item.modelRequired).map(item=><option key={item.id} value={item.id}>{item.name} · {money(item.feeAmountPaise)}</option>)}</select></label>
    <label className="block text-sm font-semibold">Find roster employees<input disabled={busy} type="search" className="mt-1 min-h-11 w-full rounded-lg border border-border bg-surface px-3" value={search} onChange={e=>setSearch(e.target.value)}/></label>
    <div className="max-h-64 space-y-2 overflow-auto">{employees.filter(row=>(row.name+' '+row.employeeNumber).toLowerCase().includes(search.toLowerCase())).map(row=><label key={row.id} className="flex min-h-11 items-center gap-3 rounded-lg border border-border p-2 text-sm"><input type="checkbox" disabled={busy} checked={selected.includes(row.id)} onChange={e=>setSelected(old=>e.target.checked?[...old,row.id]:old.filter(id=>id!==row.id))}/>{row.name} · {row.employeeNumber}{row.linkedTarangId?' · '+row.linkedTarangId:' · No linked account'}</label>)}{!employees.length&&<p className="text-sm text-text-secondary">Add employees under Employees first.</p>}</div>
    <Button variant="secondary" disabled={busy||!eventId||!selected.length} onClick={add}>Add roster entries</Button>
    {items.length>0&&<div className="space-y-3 border-t border-border pt-4"><h3 className="font-bold">Registration review · {items.length} entries</h3>{items.map((item,index)=><div className="flex flex-wrap justify-between gap-2 rounded-lg border border-border p-3 text-sm" key={index}><div><p className="font-semibold">{events.find(event=>event.id===item.eventId)?.name??item.eventId}</p><p>{item.employeeIds.map(id=>employees.find(row=>row.id===id)?.name??'Employee unavailable').join(', ')}</p></div><Button variant="ghost" disabled={busy} onClick={()=>{setItems(old=>old.filter((_,i)=>i!==index));setKey(requestKey());setAttested(false)}}>Remove</Button></div>)}<p className="font-bold">Company registration fees: {money(total)}</p><label className="flex items-start gap-2 text-sm"><input className="mt-1" type="checkbox" disabled={busy} checked={attested} onChange={e=>setAttested(e.target.checked)}/>I am authorized to register these employees on behalf of the company and have reviewed the entries and fees.</label><Button disabled={busy||!attested||!complete} isLoading={busy} onClick={()=>void submit()}>Submit company registrations</Button></div>}</>}
    {error&&<ToastFeedback tone="error" message={error} />}{notice&&<ToastFeedback tone="success" message={notice} />}
  </Panel>
}
