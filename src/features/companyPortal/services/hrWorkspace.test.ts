import { describe, expect, it } from 'vitest'
import { appendCompanyEntries, scopeCompanyPortal, summarizeCompanyBatches } from './hrWorkspace'
import type { FestivalEvent } from '@/features/events/types/event'
import type { CompanyPortalSnapshot } from '../types/companyPortal'
const solo={id:'solo',type:'INDIVIDUAL',minParticipants:1,maxParticipants:1} as FestivalEvent
const group={id:'group',type:'GROUP',minParticipants:2,maxParticipants:null} as FestivalEvent
describe('HR workspace',()=>{
  it('creates separate solo entries for multiple employees',()=>{
    expect(appendCompanyEntries([],solo,['a','b'])).toEqual([{eventId:'solo',participantUserIds:['a']},{eventId:'solo',participantUserIds:['b']}])
  })
  it('creates one group entry and supports unlimited configured maximum',()=>{
    expect(appendCompanyEntries([],group,['a','b'])).toEqual([{eventId:'group',participantUserIds:['a','b']}])
    expect(()=>appendCompanyEntries([],group,['a'])).toThrow()
  })
  it('rejects duplicate event/employee pairs and oversized submissions',()=>{
    expect(()=>appendCompanyEntries([{eventId:'solo',participantUserIds:['a']}],solo,['a'])).toThrow()
    expect(()=>appendCompanyEntries([],solo,Array.from({length:11},(_,i)=>String(i)))).toThrow()
  })
  it('scopes all company data',()=>{
    const snapshot={accounts:[],associates:[{companyId:'a'},{companyId:'b'}],invitations:[{companyId:'b'}],batches:[{companyId:'a',status:'DRAFT'},{companyId:'b'},{companyId:'a',status:'EXPIRED'}]} as CompanyPortalSnapshot
    expect(scopeCompanyPortal(snapshot,'a')).toEqual({associates:[{companyId:'a'}],invitations:[],batches:[{companyId:'a',status:'DRAFT'}]})
  })
  it('excludes expired ready batches from consolidated fees',()=>{
    const batches=[{status:'READY_FOR_PAYMENT',expiresAt:'2027-01-02T00:00:00Z',totalAmountPaise:100},{status:'READY_FOR_PAYMENT',expiresAt:'2026-12-31T00:00:00Z',totalAmountPaise:200},{status:'CONFIRMED',itemCount:2}] as CompanyPortalSnapshot['batches']
    expect(summarizeCompanyBatches(batches,new Date('2027-01-01T00:00:00Z'))).toMatchObject({readyFees:100,readyCount:1,confirmed:2})
  })
})
