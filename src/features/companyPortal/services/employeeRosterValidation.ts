import type { EmployeeRosterInput } from '../types/employeeRoster'

export const MAX_EMPLOYEE_IMPORT_ROWS = 100
export function normalizeEmployeeRoster(value: unknown): EmployeeRosterInput[] {
  if (!Array.isArray(value) || value.length<1 || value.length>MAX_EMPLOYEE_IMPORT_ROWS) throw new Error('Enter 1–100 employees at a time.')
  const rows = value.map((entry:unknown,index:number)=>{
    if (!entry || typeof entry!=='object' || Array.isArray(entry)) throw new Error('Invalid employee row '+(index+1)+'.')
    const row=entry as Record<string,unknown>
    if(Object.keys(row).length!==3 || typeof row.name!=='string' || typeof row.employeeNumber!=='string' || typeof row.mobile!=='string') throw new Error('Name, employee number and mobile are required for row '+(index+1)+'.')
    const name=row.name.trim()
    const employeeNumber=row.employeeNumber.normalize('NFKC').trim().toUpperCase()
    const mobile=row.mobile.trim().replace(/[\s-]/g,'').replace(/^\+91(?=[6-9]\d{9}$)/,'')
    if(!name||name.length>120||!employeeNumber||employeeNumber.length>60||Array.from(name+employeeNumber).some(ch=>ch.charCodeAt(0)<32||ch.charCodeAt(0)===127)||!/^[6-9]\d{9}$/.test(mobile)) throw new Error('Invalid name, employee number or Indian mobile in row '+(index+1)+'.')
    return {name,employeeNumber,mobile}
  })
  if(new Set(rows.map(r=>r.employeeNumber)).size!==rows.length || new Set(rows.map(r=>r.mobile)).size!==rows.length) throw new Error('Employee numbers and mobiles must be unique within the import.')
  return rows
}

export function parseEmployeeRosterCsv(text:string):EmployeeRosterInput[] {
  if(text.length>250_000)throw new Error('CSV file is too large.')
  const rows:string[][]=[]
  let row:string[]=[],field='',quoted=false,closed=false
  function pushField(){row.push(field);field='';closed=false}
  function pushRow(){pushField();if(row.some(cell=>cell.trim()))rows.push(row);row=[]}
  const source=text.replace(/^\uFEFF/,'')
  for(let i=0;i<source.length;i++){
    const ch=source[i]
    if(quoted){
      if(ch==='"'&&source[i+1]==='"'){field+='"';i++}
      else if(ch==='"'){quoted=false;closed=true}
      else field+=ch
    }else if(ch===',')pushField()
    else if(ch==='\r'||ch==='\n'){if(ch==='\r'&&source[i+1]==='\n')i++;pushRow()}
    else if(ch==='"'&&field===''&&!closed)quoted=true
    else if(closed||ch==='"')throw new Error('Malformed CSV quotation.')
    else field+=ch
  }
  if(quoted)throw new Error('Unclosed quoted CSV field.')
  if(field||row.length||closed)pushRow()
  if(rows.shift()?.map(v=>v.trim()).join(',')!=='name,employeeNumber,mobile')throw new Error('CSV header must be name,employeeNumber,mobile.')
  return normalizeEmployeeRoster(rows.map((cells,index)=>{
    if(cells.length!==3)throw new Error('Row '+(index+1)+' must have three fields.')
    return {name:cells[0],employeeNumber:cells[1],mobile:cells[2]}
  }))
}
