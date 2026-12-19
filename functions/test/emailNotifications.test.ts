import { describe, expect, it } from 'vitest'
import { editionJoinIntents, registrationIntents, signupIntents } from '../src/emailNotifications'

describe('email notification intents', () => {
  const profile={uid:'alice',profileCompleted:true,status:'ACTIVE',email:'alice@example.com',gender:'FEMALE'}
  const registration={id:'r1',editionId:'edition',status:'PENDING_PAYMENT',participantIds:['alice','hr:provisional'],confirmedParticipantIds:['alice','hr:provisional']}
  it('queues signup once on completion, not on a subsequent edit', () => {
    expect(signupIntents('alice', {profileCompleted:false}, profile)).toEqual([{kind:'SIGNUP_COMPLETED',recipientUid:'alice',editionId:null,sourceId:'alice'}])
    expect(signupIntents('alice', profile, profile)).toEqual([])
    expect(signupIntents('alice', undefined, {...profile,email:null})).toEqual([])
  })
  it('queues the edition join by authenticated user, not provisional identity', () => {
    expect(editionJoinIntents('edition','alice',{editionId:'edition',userId:'alice',tarangId:'TRG-001'})).toHaveLength(1)
    expect(editionJoinIntents('edition','hr:provisional',{editionId:'edition',userId:'hr:provisional',tarangId:'TRG-002'})).toEqual([])
  })
  it('distinguishes pending payment from confirmation, skips expired records and unmapped employees', () => {
    expect(registrationIntents('edition','r1',undefined,registration)).toMatchObject([{kind:'REGISTRATION_PENDING_PAYMENT',recipientUid:'alice'}])
    expect(registrationIntents('edition','r1',registration,registration)).toEqual([])
    expect(registrationIntents('edition','r1',registration,{...registration,status:'CONFIRMED'})).toMatchObject([{kind:'REGISTRATION_CONFIRMED',recipientUid:'alice'}])
    expect(registrationIntents('edition','r1',registration,{...registration,status:'EXPIRED'})).toEqual([])
  })
  it('queues registration after verified mobile claim without notifying existing participants again', () => {
    expect(registrationIntents('edition','r1',registration,{...registration,participantIds:['alice','bob'],confirmedParticipantIds:['alice','bob']})).toMatchObject([{kind:'REGISTRATION_PENDING_PAYMENT',recipientUid:'bob'}])
  })
})
