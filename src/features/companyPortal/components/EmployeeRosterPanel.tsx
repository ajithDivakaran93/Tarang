import { isGender } from '../../auth/types/gender'
import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useEffect, useState } from 'react'
import { Button } from '@/shared/ui/Button'
import { Alert } from '@/shared/ui/Alert'
import { Panel } from '@/shared/ui/Panel'
import { StatusBadge } from '@/shared/ui/StatusBadge'
import { employeeRosterService } from '../services/employeeRosterService'
import { normalizeEmployeeRoster, parseEmployeeRosterCsv } from '../services/employeeRosterValidation'
import type { EmployeeRosterInput, EmployeeRosterRow } from '../types/employeeRoster'
import type { CompanyDirectoryEmployee } from '../types/companyPortal'

const blank:EmployeeRosterInput={name:'',employeeNumber:'',mobile:''}
const field='mt-1 min-h-11 w-full rounded-lg border border-border bg-surface px-3'
function errorMessage(error:unknown){
  if(error instanceof Error && 'code' in error && /functions\/(invalid-argument|already-exists|failed-precondition)$/.test(String(error.code)))return error.message
  return 'Employee operation failed. Check company access and try again.'
}

export function EmployeeRosterPanel({editionId,companyId,members}:{editionId:string;companyId:string;members:CompanyDirectoryEmployee[]}){
  const [rows,setRows]=useState<EmployeeRosterRow[]>([])
  const [state,setState]=useState<'loading'|'ready'|'error'>('loading')
  const [revision,setRevision]=useState(0)
  const [input,setInput]=useState<EmployeeRosterInput>(blank)
  const [csv,setCsv]=useState<EmployeeRosterInput[]|null>(null)
  const [fileName,setFileName]=useState('')
  const [search,setSearch]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [validationError,setValidationError]=useState('')
  const [notice,setNotice]=useState('')
  const [linking,setLinking]=useState('')
  const [target,setTarget]=useState('')
  useEffect(()=>{
    let active=true
    async function load(){
      setState('loading')
      setRows([])
      try{
        const records:EmployeeRosterRow[]=[]
        let cursor:string|null=null
        do{
          const page=await employeeRosterService.list(editionId,companyId,cursor)
          if(!active)return
          records.push(...page.employees)
          if(page.nextCursor!==null&&page.nextCursor===cursor)throw new Error('Invalid cursor.')
          cursor=page.nextCursor
        }while(cursor!==null)
        if(active){setRows(records);setState('ready')}
      }catch{if(active)setState('error')}
    }
    void load()
    return()=>{active=false}
  },[editionId,companyId,revision])
  function change(key:keyof EmployeeRosterInput,value:string){setInput(previous=>({...previous,[key]:value}))}
  async function save(employees:EmployeeRosterInput[],bulk=false){
    if(busy)return
    setBusy(true);setError('');setNotice('');setValidationError('')
    try{
      const result=await employeeRosterService.save(editionId,companyId,employees)
      setNotice(result.created+' added · '+result.unchanged+' already in roster'+(result.updated?' · '+result.updated+' updated':''))
      if(bulk){setCsv(null);setFileName('')}else setInput(blank)
      setRevision(v=>v+1)
    }catch(cause){setError(errorMessage(cause))}finally{setBusy(false)}
  }
  function add(){
    setError('');setNotice('');setValidationError('')
    try{void save(normalizeEmployeeRoster([input]))}catch(cause){setValidationError(cause instanceof Error?cause.message:'Invalid employee.')}
  }
  async function selectFile(file:File|undefined){
    setCsv(null);setFileName('');setError('');setNotice('');setValidationError('')
    if(!file)return
    setBusy(true)
    try{
      if(file.size>250_000)throw new Error('CSV file is too large.')
      setCsv(parseEmployeeRosterCsv(await file.text()));setFileName(file.name)
    }catch(cause){setValidationError(cause instanceof Error?cause.message:'Invalid CSV file.')}finally{setBusy(false)}
  }
  async function link(){
    if(busy||!target||!linking)return
    setBusy(true);setError('');setNotice('');setValidationError('')
    try{
      const result=await employeeRosterService.link(editionId,companyId,linking,target)
      setNotice('Linked Tarang ID '+result.linkedTarangId+'.');setLinking('');setTarget('');setRevision(v=>v+1)
    }catch(cause){setError(errorMessage(cause))}finally{setBusy(false)}
  }
  const linkedIds=new Set(rows.map(row=>row.linkedUserId).filter(Boolean))
  const visible=rows.filter(row=>[row.name,row.employeeNumber,row.mobile,row.linkedTarangId??''].some(value=>value.toLowerCase().includes(search.trim().toLowerCase())))
  return <Panel className="space-y-5 p-4 sm:p-6">
    <div><h2 className="text-xl font-bold text-primary">Employee roster</h2><p className="mt-2 text-sm text-text-secondary">Add employees without a Tarang account. Link them to a matching edition participant when available. This does not register them for an event or verify their HR associate status.</p></div>
    <form onSubmit={event=>{event.preventDefault();add()}} className="grid gap-3 sm:grid-cols-3">
      <label className="text-sm font-semibold">Employee name<input required maxLength={120} className={field} value={input.name} onChange={event=>change('name',event.target.value)} disabled={busy}/></label>
      <label className="text-sm font-semibold">Employee number<input required maxLength={60} className={field} value={input.employeeNumber} onChange={event=>change('employeeNumber',event.target.value)} disabled={busy}/></label>
      <label className="text-sm font-semibold">Mobile number<input required type="tel" className={field} value={input.mobile} onChange={event=>change('mobile',event.target.value)} disabled={busy}/></label>
      <label className="text-sm font-semibold">Gender (required for restricted events)<select className={field} value={input.gender??''} onChange={event=>{const value=event.target.value;setInput(previous=>({...previous,gender:isGender(value)?value:null}))}} disabled={busy}><option value="">Not provided</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option><option value="PREFER_NOT_TO_SAY">Prefer not to say</option></select></label>
      <div className="sm:col-span-3"><Button type="submit" disabled={busy}>Add employee</Button></div>
    </form>
    <div className="space-y-3 border-t border-border pt-4"><h3 className="font-bold text-primary">Import employees (CSV)</h3><p className="text-sm text-text-secondary">Save Excel as CSV using columns name,employeeNumber,mobile,gender (gender is optional; use MALE, FEMALE, OTHER or PREFER_NOT_TO_SAY). Import up to 100 employees at a time.</p>
      <a className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline" href="data:text/csv;charset=utf-8,name%2CemployeeNumber%2Cmobile%2Cgender%0A" download="tarang-employee-template.csv">Download CSV template</a>
      <label className="block text-sm font-semibold">Choose employee CSV<input type="file" className="mt-2 block w-full text-sm" accept=".csv,text/csv" disabled={busy} onChange={event=>{void selectFile(event.target.files?.[0]);event.target.value=''}}/></label>
      {csv&&<div className="space-y-3 rounded-lg border border-border p-3"><p className="font-semibold">{fileName} · {csv.length} rows ready for review</p><div className="max-h-48 overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th>Name</th><th>Employee number</th><th>Mobile</th><th>Gender</th></tr></thead><tbody>{csv.map(row=><tr key={row.employeeNumber}><td>{row.name}</td><td>{row.employeeNumber}</td><td>{row.mobile}</td><td>{row.gender?.replaceAll('_',' ')??'Not provided'}</td></tr>)}</tbody></table></div><div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={()=>void save(csv,true)}>Import {csv.length} employees</Button><Button disabled={busy} variant="secondary" onClick={()=>{setCsv(null);setFileName('')}}>Cancel import</Button></div></div>}
    </div>
    {validationError&&<Alert tone="error">{validationError}</Alert>}{error&&<ToastFeedback tone="error" message={error} />}{notice&&<ToastFeedback tone="success" message={notice} />}
    <div className="flex flex-wrap items-end justify-between gap-3 border-t border-border pt-4"><label className="flex-1 text-sm font-semibold">Search roster<input type="search" className={field} value={search} onChange={event=>setSearch(event.target.value)}/></label><Button variant="secondary" disabled={busy||state==='loading'} onClick={()=>setRevision(v=>v+1)}>Refresh roster</Button></div>
    {state==='loading'?<p role="status">Loading employee roster…</p>:state==='error'?<Alert tone="error">Employee roster could not be loaded.</Alert>:<>
      <p className="text-sm text-text-secondary">{visible.length} of {rows.length} employee records</p>
      {visible.length===0?<p className="text-sm text-text-secondary">No matching employee records.</p>:visible.map(row=><div key={row.id} className="space-y-2 rounded-lg border border-border p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold">{row.name}</p><p className="text-sm text-text-secondary">{row.employeeNumber} · {row.mobile} · {row.gender?.replaceAll('_',' ')??'Gender not provided'}</p></div><StatusBadge>{row.linkedTarangId?'Linked: '+row.linkedTarangId:'Not linked'}</StatusBadge></div>
      {!row.linkedUserId&&(linking===row.id?<div className="space-y-2"><label className="block text-sm font-semibold">Matching Tarang participant<select className={field} value={target} onChange={event=>setTarget(event.target.value)} disabled={busy}><option value="">Select participant</option>{members.filter(member=>!linkedIds.has(member.userId)).map(member=><option key={member.userId} value={member.userId}>{member.fullName} · {member.tarangId}</option>)}</select></label><p className="text-xs text-text-secondary">The verified mobile must match the roster entry.</p><div className="flex gap-2"><Button disabled={busy||!target} onClick={()=>void link()}>Confirm link</Button><Button variant="secondary" disabled={busy} onClick={()=>{setLinking('');setTarget('')}}>Cancel</Button></div></div>:<Button variant="secondary" disabled={busy||!members.length} onClick={()=>{setLinking(row.id);setTarget('')}}>Link Tarang account</Button>)}</div>)}
    </>}
  </Panel>
}
