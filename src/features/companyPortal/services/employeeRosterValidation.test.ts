import { describe,expect,it } from 'vitest'
import { normalizeEmployeeRoster,parseEmployeeRosterCsv } from './employeeRosterValidation'
const row={name:'Employee One',employeeNumber:' ab-001 ',mobile:'+91 98765 43210'}
describe('HR employee roster',()=>{
  it('normalizes employee number and mobile without losing leading zeros',()=>{
    expect(normalizeEmployeeRoster([row])).toEqual([{name:'Employee One',employeeNumber:'AB-001',mobile:'9876543210'}])
    expect(normalizeEmployeeRoster([{...row,employeeNumber:'0001'}])[0].employeeNumber).toBe('0001')
  })
  it('rejects duplicate IDs or normalized mobile numbers and invalid rows',()=>{
    expect(()=>normalizeEmployeeRoster([row,{...row,employeeNumber:'AB-001',mobile:'8765432109'}])).toThrow(/unique/)
    expect(()=>normalizeEmployeeRoster([row,{...row,employeeNumber:'other',mobile:'9876543210'}])).toThrow(/unique/)
    expect(()=>normalizeEmployeeRoster([{...row,mobile:'123'}])).toThrow()
    expect(()=>normalizeEmployeeRoster([{...row,userId:'forged'}])).toThrow()
    expect(()=>normalizeEmployeeRoster(Array.from({length:101},()=>row))).toThrow()
  })
  it('parses quoted CSV with header and BOM',()=>{
    expect(parseEmployeeRosterCsv('\uFEFFname,employeeNumber,mobile\r\n"One, Employee",0001,9876543210\r\n')).toEqual([{name:'One, Employee',employeeNumber:'0001',mobile:'9876543210'}])
    expect(()=>parseEmployeeRosterCsv('name,mobile\nEmployee,9876543210')).toThrow(/header/)
    expect(()=>parseEmployeeRosterCsv('name,employeeNumber,mobile\n"unclosed,1,9876543210')).toThrow()
  })
})

it('accepts the optional gender column and rejects unsupported values',()=>{
  expect(parseEmployeeRosterCsv('name,employeeNumber,mobile,gender\nEmployee,001,9876543210,female')[0].gender).toBe('FEMALE')
  expect(()=>parseEmployeeRosterCsv('name,employeeNumber,mobile,gender\nEmployee,001,9876543210,invalid')).toThrow('Invalid gender')
})
