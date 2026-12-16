import { describe, expect, it } from 'vitest'
import { buildParticipantDashboard } from './participantDashboard'
import type { EventRegistration } from '@/features/registrations/types/eventRegistration'
import type { FestivalEvent } from '@/features/events/types/event'
const now = new Date('2027-01-01T00:00:00Z')
const later = new Date('2027-01-02T00:00:00Z')
const entry = (overrides: Partial<EventRegistration> = {}) => ({id:'r1',editionId:'e1',eventId:'ev1',participantIds:['u1'],pendingParticipantIds:[],origin:'PARTICIPANT',type:'INDIVIDUAL',status:'PENDING_PAYMENT',paymentStatus:'PENDING',paymentResponsibility:{type:'PARTICIPANT',userId:'u1'},paymentOrderId:null,amountPaise:100,currency:'INR',expiresAt:later,...overrides} as EventRegistration)
describe('participant dashboard',()=>{
  it('isolates edition and participant and excludes terminal entries from active totals',()=>{
    const data=buildParticipantDashboard([entry(),entry({editionId:'e2'}),entry({participantIds:['u2']}),entry({status:'CANCELLED'}),entry({status:'EXPIRED'}),entry({id:'r2',type:'GROUP'})],[],'e1','u1',now)
    expect(data.solo).toBe(1);expect(data.groups).toBe(1);expect(data.payable.totalAmountPaise).toBe(200)
  })
  it('excludes expired and company-paid entries from personal fees',()=>{
    const data=buildParticipantDashboard([entry({expiresAt:now}),entry({origin:'COMPANY'}),entry()],[],'e1','u1',now)
    expect(data.payable.totalAmountPaise).toBe(100);expect(data.earliestDeadline).toEqual(later)
  })
  it('shows only announced future confirmed events and current personal invitations',()=>{
    const data=buildParticipantDashboard([entry({status:'CONFIRMED'}),entry({id:'r2',status:'PENDING_MEMBER_CONFIRMATION',pendingParticipantIds:['u1']})],[{id:'ev1',editionId:'e1',startsAt:later},{id:'ev2',editionId:'e1',startsAt:later}] as FestivalEvent[],'e1','u1',now)
    expect(data.upcoming.map(e=>e.id)).toEqual(['ev1']);expect(data.invitations.length).toBe(1)
  })
})
