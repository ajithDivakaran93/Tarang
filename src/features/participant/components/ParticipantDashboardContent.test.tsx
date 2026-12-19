import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { DEFAULT_EDITION_FEATURE_FLAGS, type Edition } from '@/features/editions/types/edition'
import type { EditionMembership } from '@/features/membership/types/membership'
import type { EventRegistration } from '@/features/registrations/types/eventRegistration'
import { buildParticipantDashboard } from '../services/participantDashboard'
import { ParticipantDashboardContent } from './ParticipantDashboardContent'

const now = new Date('2027-01-01T00:00:00Z')
const later = new Date('2027-01-02T00:00:00Z')
const edition: Edition = { id:'edition-a',name:'Tarang',code:'tarang',seasonLabel:null,status:'REGISTRATION_OPEN',startDate:null,endDate:null,registrationOpenAt:null,registrationCloseAt:null,isPublic:true,isFeatured:true,branding:{title:null,subtitle:null,logoUrl:null},featureFlags:DEFAULT_EDITION_FEATURE_FLAGS,createdAt:now,updatedAt:now }
const membership: EditionMembership = { editionId:'edition-a', userId:'user-a',tarangId:'TRG-001',companyId:'company-a',companyNameSnapshot:'Example Company',createdAt:now,updatedAt:now }
function entry(overrides: Partial<EventRegistration> = {}): EventRegistration {
  return {id:'entry-a',editionId:'edition-a',eventId:'event-a',eventCodeSnapshot:'painting',eventNameSnapshot:'Painting',type:'INDIVIDUAL',participantIds:['user-a'],participantTarangIds:['TRG-001'],confirmedParticipantIds:['user-a'],pendingParticipantIds:[],initiatorUserId:'user-a',companyId:'company-a',companyNameSnapshot:'Example Company',origin:'PARTICIPANT',paymentResponsibility:{type:'PARTICIPANT',userId:'user-a',companyId:null,batchId:null},paymentOrderId:null,amountPaise:100,currency:'INR',status:'PENDING_PAYMENT',paymentStatus:'PENDING',idempotencyKey:'request-1234567890',expiresAt:later,cancelledAt:null,cancelledByUid:null,createdAt:now,updatedAt:now,...overrides}
}
function show(entries: EventRegistration[] = []) {
  return render(<MemoryRouter><ParticipantDashboardContent edition={edition} membership={membership} data={buildParticipantDashboard(entries,[],edition.id,membership.userId,now)} events={[]} rosters={{}} scheduleUnavailable={false} uid={membership.userId}/></MemoryRouter>)
}
describe('participant festival dashboard', () => {
  it('puts registrations before schedule and fees in reading and mobile order', () => {
    show([entry(),entry({id:'expired',eventNameSnapshot:'Hidden event',status:'EXPIRED'})])
    const regs=screen.getByRole('region',{name:'My Registrations'})
    const schedule=screen.getByRole('region',{name:'Upcoming confirmed events'})
    const fees=screen.getByRole('region',{name:'Registration fees'})
    expect(regs.compareDocumentPosition(schedule) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(schedule.compareDocumentPosition(fees) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(regs).getByText('Painting')).toBeInTheDocument()
    expect(screen.queryByText('Hidden event')).not.toBeInTheDocument()
    expect(within(fees).getByText('1 self-paid entry awaiting payment.')).toBeInTheDocument()
  })
  it('offers clear edition navigation and a meaningful empty state without arrows', () => {
    show()
    const nav=screen.getByRole('navigation',{name:'Edition registration navigation'})
    expect(within(nav).getByRole('link',{name:'My Dashboard'})).toHaveAttribute('aria-current','page')
    expect(within(nav).getByRole('link',{name:'Explore events'})).toHaveAttribute('href','/editions/edition-a/events')
    expect(within(nav).getByRole('link',{name:'My Registrations (0)'})).toHaveAttribute('href','/participant/editions/edition-a/events')
    expect(within(nav).getByRole('link',{name:'Registration Summary (0)'})).toHaveAttribute('href','/participant/editions/edition-a/cart')
    expect(screen.getByText('No active registrations yet.')).toBeInTheDocument()
    expect(screen.queryByText(/Action required/)).not.toBeInTheDocument()
    expect(nav).not.toHaveTextContent(/[←→]/)
  })
})
