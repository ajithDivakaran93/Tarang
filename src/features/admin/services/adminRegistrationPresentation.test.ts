import { describe, expect, it } from 'vitest'
import { csvCell, registrationCsv, emptyFilters, filterRegistrations, registrationStats } from './adminRegistrationPresentation'
import type { AdminRegistrationRow } from './adminRegistrationService'
const row = {id:'r1',eventName:'Group Song',companyName:'Example',companyId:'c1',eventId:'e1',coordinatorName:'Sample',participants:[{name:'Member',tarangId:'TRG-001'}],type:'GROUP',status:'PENDING_PAYMENT',paymentStatus:'PENDING'} as AdminRegistrationRow
describe('admin registration reports',()=>{
  it('searches participant names and Tarang IDs',()=>{
    expect(filterRegistrations([row],{...emptyFilters,search:'trg-001'})).toEqual([row])
    expect(filterRegistrations([row],{...emptyFilters,search:'member'})).toEqual([row])
  })
  it('combines filters',()=>{
    expect(filterRegistrations([row],{...emptyFilters,type:'INDIVIDUAL',company:'c1'})).toEqual([])
    expect(filterRegistrations([row],{...emptyFilters,type:'GROUP',company:'c1'})).toEqual([row])
  })
  it('counts records and active entries separately',()=>{
    expect(registrationStats([row,{...row,status:'CANCELLED'}])).toEqual({total:2,active:1,solo:0,group:1,confirmed:0,pending:1})
  })
  it('hides expired registrations before search, totals and CSV export',()=>{
    const expired={...row,id:'expired-only',eventName:'Expired event',status:'EXPIRED' as const}
    expect(filterRegistrations([row,expired],emptyFilters)).toEqual([row])
    expect(filterRegistrations([row,expired],{...emptyFilters,status:'EXPIRED'})).toEqual([])
    expect(registrationStats([row,expired]).total).toBe(1)
    expect(registrationCsv([row,expired])).not.toContain('expired-only')
  })
  it('excludes cancelled entries with expired payment without hiding ordinary cancellations',()=>{
    const expiredPayment={...row,id:'expired-payment',status:'CANCELLED' as const,paymentStatus:'EXPIRED' as const}
    const cancelled={...row,id:'ordinary-cancelled',status:'CANCELLED' as const}
    expect(filterRegistrations([row,expiredPayment,cancelled],emptyFilters)).toEqual([row,cancelled])
    expect(registrationStats([row,expiredPayment,cancelled]).total).toBe(2)
    expect(registrationCsv([row,expiredPayment,cancelled])).not.toContain('expired-payment')
  })
  it('escapes CSV quotes and formula prefixes',()=>{
    expect(csvCell('a"b')).toBe('"a""b"')
    expect(csvCell('=1+1')).toBe('"\'=1+1"')
    expect(csvCell('  @SUM(A1)')).toBe('"\'  @SUM(A1)"')
  })
})
