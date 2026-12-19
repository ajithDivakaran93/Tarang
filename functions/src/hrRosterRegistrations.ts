import { genderCategory } from '../../src/features/auth/types/gender'
import { Timestamp, type Firestore, type DocumentReference, type DocumentSnapshot } from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { requireCompanyAuthority, requireCompanyPortalEdition } from './companyPortal'
import { hasExactFields, isRecord, requireAuthenticatedUid, requireEligibleGlobalUser, throwSanitizedCallableError } from './backendValidation'
import { validateFirebaseIdentifier } from '../../src/features/membership/services/membershipValidation'
import { validateIdempotencyKey } from '../../src/features/registrations/services/registrationValidation'
import { companyCounterRef,eventCounterRef,participantCounterRef,parseRegistration,readCounter,requireMembership,requireRegistrationEvent,stableKey,writeCounter,PAYMENT_RESERVATION_MINUTES } from './eventRegistrationState'
import { reserveSoloSlots } from './soloRegistrationLimit'
import { requireSharedCompanyQuota } from './sharedCompanyQuota'
import { matchesGenderEligibility, requireGenderEligibility } from './genderEligibility'
import { requireTestAccess } from './testEditionAccess'
import { createMembershipAllocationPlan,requireSafeAllocatorInitialization,requireIdentityPolicy,formatTarangId } from './participantIdentity'
import { mobileClaimRef,HR_PROVISIONAL_PREFIX,isProvisionalParticipant } from './hrClaimIdentity'
import type { EventRegistrationContract } from '../../src/features/registrations/types/eventRegistration'
import type { EmployeeRosterRow } from '../../src/features/companyPortal/types/employeeRoster'
import { parseEmployee } from './companyEmployeeRoster'

const MAX_ENTRIES=10,MAX_SLOTS=100,MAX_ACTIVE_UNCLAIMED=100
function fail(message:string):never{throw new HttpsError('failed-precondition',message)}
function id(value:unknown):string{if(typeof value!=='string'||validateFirebaseIdentifier(value,'Identifier'))throw new HttpsError('invalid-argument','Invalid identifier.');return value}
function inc(map:Map<string,number>,key:string){map.set(key,(map.get(key)??0)+1)}
type Item={eventId:string;employeeIds:string[]}
type Identity={key:string;tarangId:string;employee:EmployeeRosterRow;claimRef:DocumentReference;newClaim:boolean;claimedUid:string|null}
function parseItems(value:unknown):Item[]{
  if(!Array.isArray(value)||value.length<1||value.length>MAX_ENTRIES)throw new HttpsError('invalid-argument','Submit 1–10 event entries.')
  const items=value.map(item=>{
    if(!isRecord(item)||!hasExactFields(item,['eventId','employeeIds'])||!Array.isArray(item.employeeIds)||!item.employeeIds.length)throw new HttpsError('invalid-argument','Invalid entry.')
    const employeeIds=item.employeeIds.map(id)
    if(new Set(employeeIds).size!==employeeIds.length)throw new HttpsError('invalid-argument','Duplicate employee in entry.')
    return {eventId:id(item.eventId),employeeIds}
  })
  const pairs=items.flatMap(item=>item.employeeIds.map(employee=>stableKey(item.eventId,employee)))
  if(pairs.length>MAX_SLOTS||new Set(pairs).size!==pairs.length)throw new HttpsError('invalid-argument','Duplicate event/employee or too many participants.')
  return items
}
export function submitHrRosterBatchHandler(database:Firestore){
  return async(request:CallableRequest<unknown>)=>{
    const uid=requireAuthenticatedUid(request)
    if(!isRecord(request.data)||!hasExactFields(request.data,['editionId','companyId','items','idempotencyKey','attested','expectedAmountPaise'])||request.data.attested!==true||typeof request.data.expectedAmountPaise!=='number'||!Number.isSafeInteger(request.data.expectedAmountPaise)||request.data.expectedAmountPaise<0||typeof request.data.idempotencyKey!=='string'||validateIdempotencyKey(request.data.idempotencyKey))throw new HttpsError('invalid-argument','Review and attest to the registration request.')
    const editionId=id(request.data.editionId),companyId=id(request.data.companyId),key=request.data.idempotencyKey,items=parseItems(request.data.items)
    const expectedAmountPaise=request.data.expectedAmountPaise
    const fingerprint=stableKey(JSON.stringify(items),String(expectedAmountPaise))
    const batchId=stableKey('hr-roster',uid,key)
    const editionRef=database.doc(`editions/${editionId}`),batchRef=editionRef.collection('companyBatches').doc(batchId),account=editionRef.collection('companyAccounts').doc(companyId)
    try{return await database.runTransaction(async tx=>{
      const authority=await requireCompanyAuthority(tx,database,editionId,companyId,uid)
      const [edition,prior]=await Promise.all([tx.get(editionRef),tx.get(batchRef)])
      requireCompanyPortalEdition(edition,editionId)
      if(prior.exists){const data=prior.data()!;if(data.companyId!==companyId||data.createdByUid!==uid||data.fingerprint!==fingerprint||data.registrationMode!=='HR_ROSTER')throw new HttpsError('already-exists','Request key conflicts.');return {batchId,status:data.status,totalAmountPaise:data.totalAmountPaise}}
      const employees=[...new Set(items.flatMap(item=>item.employeeIds))]
      const identities=new Map<string,Identity>()
      const links=new Map<string,DocumentReference>()
      const now=Timestamp.now()
      const allocatorRef=editionRef.collection('internal').doc('tarangIdAllocator')
      const [policy,allocator]=await Promise.all([tx.get(editionRef.collection('settings').doc('participantIdentity')),tx.get(allocatorRef)])
      let nextSequence:number|null=null
      for(const employeeId of employees){
        const row=parseEmployee(await tx.get(account.collection('employeeRoster').doc(employeeId)),editionId,companyId)
        const mobile='+91'+row.mobile,claimRef=mobileClaimRef(database,editionId,mobile),claim=await tx.get(claimRef)
        const global=await tx.get(database.collection('users').where('mobileE164','==',mobile).limit(2))
        if(global.size>1)fail('Employee mobile matches multiple accounts. Contact administration.')
        const candidate=global.docs[0]
        const memberDoc=candidate?await tx.get(editionRef.collection('memberships').doc(candidate.id)):null
        const member=memberDoc?.exists?requireMembership(memberDoc,editionId,memberDoc.id):null
        if(member&&member.companyId!==companyId)fail('Employee already belongs to another company in this edition.')
        if(row.linkedUserId&&(!member||member.userId!==row.linkedUserId))fail('Employee account link must be reviewed.')
        if(claim.exists){
          const data=claim.data()!
          if(data.editionId!==editionId||data.companyId!==companyId||data.employeeId!==employeeId||typeof data.participantKey!=='string'||typeof data.tarangId!=='string')fail('Mobile already has a different HR identity in this edition.')
          if(data.claimedUid!==null){
            if(!member||data.claimedUid!==member.userId||data.participantKey!==member.userId||data.tarangId!==member.tarangId)fail('Employee account identity changed. Contact administration.')
            requireEligibleGlobalUser(candidate!,member.userId)
            await requireTestAccess(database,editionId,[member.userId],tx)
          }else if(member)fail('Participant must open their dashboard to claim existing HR entries first.')
          identities.set(employeeId,{key:data.participantKey,tarangId:data.tarangId,employee:row,claimRef,newClaim:false,claimedUid:data.claimedUid})
          continue
        }
        if(member){
          requireEligibleGlobalUser(candidate,member.userId);await requireTestAccess(database,editionId,[member.userId],tx)
          identities.set(employeeId,{key:member.userId,tarangId:member.tarangId,employee:row,claimRef,newClaim:true,claimedUid:member.userId})
        }else{
          const participantKey=HR_PROVISIONAL_PREFIX+stableKey(editionId,companyId,employeeId)
          let tarangId:string
          if(nextSequence===null){
            const plan=createMembershipAllocationPlan({editionId,userId:participantKey,companyId,companyNameSnapshot:authority.company.name,policySnapshot:policy,allocatorSnapshot:allocator})
            requireSafeAllocatorInitialization(plan,plan.allocatorExists?null:await tx.get(editionRef.collection('memberships').limit(1)))
            nextSequence=plan.nextSequence;tarangId=plan.membership.tarangId
          }else{tarangId=formatTarangId(requireIdentityPolicy(policy,editionId),nextSequence);nextSequence++}
          identities.set(employeeId,{key:participantKey,tarangId,employee:row,claimRef,newClaim:true,claimedUid:null})
        }
      }
      for(const person of identities.values())if(person.claimedUid!==null&&person.employee.linkedUserId===null){
        const reservation=account.collection('employeeUserReservations').doc(stableKey('user',person.claimedUid))
        if((await tx.get(reservation)).exists)fail('Employee account already linked to another roster row.')
        links.set(person.employee.id,reservation)
      }
      const participantPairs=new Map<string,{eventId:string;key:string;ref:DocumentReference;snapshot:DocumentSnapshot}>()
      const eventCounts=new Map<string,number>(),soloAdditions=new Map<string,number>()
      const eventData=new Map<string,Awaited<ReturnType<typeof requireRegistrationEvent>>>()
      const contracts:EventRegistrationContract[]=[]
      let total=0
      for(const [index,item] of items.entries()){
        const event=eventData.get(item.eventId)??requireRegistrationEvent(await tx.get(editionRef.collection('events').doc(item.eventId)),editionId,item.eventId,now.toDate())
        eventData.set(item.eventId,event)
        const people=item.employeeIds.map(employeeId=>identities.get(employeeId)!)
        if(people.length>50||(event.type==='INDIVIDUAL'&&people.length!==1)||people.length<event.minParticipants||(event.maxParticipants!==null&&people.length>event.maxParticipants))fail('Participant count does not match '+event.name+'.')
        if(event.modelRequired)fail('Model-required events must use the existing consent-based registration.')
        if(people.some(person=>person.claimedUid===null&&!matchesGenderEligibility(event.genderEligibility,genderCategory(person.employee.gender))))fail('The selected roster employee needs matching declared gender for this restricted event.')
        await requireGenderEligibility(database,event,editionId,people.filter(person=>person.claimedUid!==null).map(person=>person.key),tx)
        for(const person of people){
          const pair=stableKey(item.eventId,person.key)
          if(participantPairs.has(pair))fail('Employee is already selected for this event.')
          const ref=participantCounterRef(database,editionId,item.eventId,person.key),snapshot=await tx.get(ref)
          const current=readCounter(snapshot,{editionId,eventId:item.eventId,userId:person.key})
          if(event.maxEntriesPerParticipant!==null&&current.heldEntries>=event.maxEntriesPerParticipant)throw new HttpsError('resource-exhausted','A participant event-entry limit was reached.')
          participantPairs.set(pair,{eventId:item.eventId,key:person.key,ref,snapshot})
          if(event.type==='INDIVIDUAL')inc(soloAdditions,person.key)
        }
        inc(eventCounts,item.eventId);total+=event.feeAmountPaise
        contracts.push({id:stableKey(batchId,String(index)),editionId,eventId:event.id,eventCodeSnapshot:event.code,eventNameSnapshot:event.name,type:event.type,participantIds:people.map(person=>person.key),participantTarangIds:people.map(person=>person.tarangId),confirmedParticipantIds:people.map(person=>person.key),pendingParticipantIds:[],initiatorUserId:uid,companyId,companyNameSnapshot:authority.company.name,origin:'COMPANY',paymentResponsibility:{type:'COMPANY',userId:null,companyId,batchId},paymentOrderId:null,amountPaise:event.feeAmountPaise,currency:'INR',status:'CONFIRMED',paymentStatus:'NOT_REQUIRED',idempotencyKey:`hr:${batchId}:${index}`,expiresAt:null,cancelledAt:null,cancelledByUid:null})
      }
      if(total!==expectedAmountPaise)fail('Event fees changed. Refresh and review the total.')
      const aggregates=await Promise.all([...eventCounts].map(async([eventId,count])=>({eventId,count,aggregate:await tx.get(eventCounterRef(database,editionId,eventId)),company:await tx.get(companyCounterRef(database,editionId,eventId,companyId))})))
      for(const item of aggregates){const event=eventData.get(item.eventId)!;if((event.capacity!==null&&readCounter(item.aggregate,{editionId,eventId:item.eventId}).heldEntries+item.count>event.capacity)||(event.maxEntriesPerCompany!==null&&readCounter(item.company,{editionId,eventId:item.eventId,companyId}).heldEntries+item.count>event.maxEntriesPerCompany))throw new HttpsError('resource-exhausted','Company quota or event capacity exceeded.')}
      await requireSharedCompanyQuota(database,tx,editionId,companyId,eventCounts)
      for(const person of identities.values())if(isProvisionalParticipant(person.key)){
        const existing=await tx.get(editionRef.collection('eventRegistrations').where('participantIds','array-contains',person.key))
        const active=existing.docs.filter(doc=>['PENDING_PAYMENT','CONFIRMED','PENDING_MEMBER_CONFIRMATION'].includes(doc.data().status)).length
        if(active+contracts.filter(entry=>entry.participantIds.includes(person.key)).length>MAX_ACTIVE_UNCLAIMED)throw new HttpsError('resource-exhausted','Claim the employee account before adding more than 100 active entries.')
      }
      await reserveSoloSlots(database,tx,editionId,soloAdditions)
      // All reads complete above; all reservations and writes commit atomically.
      if(nextSequence!==null)tx.set(allocatorRef,{editionId,nextSequence,updatedAt:now})
      for(const person of identities.values())if(person.newClaim){
        tx.create(person.claimRef,{editionId,companyId,employeeId:person.employee.id,participantKey:person.key,tarangId:person.tarangId,claimedUid:person.claimedUid,createdAt:now,updatedAt:now})
        if(isProvisionalParticipant(person.key))tx.create(editionRef.collection('hrParticipantIdentities').doc(person.key),{editionId,companyId,employeeId:person.employee.id,name:person.employee.name,tarangId:person.tarangId,createdAt:now})
      }
      for(const person of identities.values()){
        const link=links.get(person.employee.id)
        if(link){
          tx.create(link,{editionId,companyId,employeeId:person.employee.id,createdAt:now})
          tx.update(account.collection('employeeRoster').doc(person.employee.id),{linkedUserId:person.claimedUid,linkedTarangId:person.tarangId,linkedByUid:uid,updatedAt:now})
        }
      }
      const paid=total>0,expiresAt=paid?Timestamp.fromMillis(now.toMillis()+PAYMENT_RESERVATION_MINUTES*60_000):null
      for(const contract of contracts)tx.create(editionRef.collection('eventRegistrations').doc(contract.id),{...contract,status:paid?'PENDING_PAYMENT':'CONFIRMED',paymentStatus:paid?'PENDING':'NOT_REQUIRED',expiresAt,createdAt:now,updatedAt:now})
      for(const item of participantPairs.values()){const identity={editionId,eventId:item.eventId,userId:item.key},counter=readCounter(item.snapshot,identity);writeCounter(tx,item.ref,identity,{heldEntries:counter.heldEntries+1,confirmedEntries:counter.confirmedEntries+(paid?0:1)},now)}
      for(const item of aggregates){const a={editionId,eventId:item.eventId},co={...a,companyId};const ac=readCounter(item.aggregate,a),cc=readCounter(item.company,co);writeCounter(tx,item.aggregate.ref,a,{heldEntries:ac.heldEntries+item.count,confirmedEntries:ac.confirmedEntries+(paid?0:item.count)},now);writeCounter(tx,item.company.ref,co,{heldEntries:cc.heldEntries+item.count,confirmedEntries:cc.confirmedEntries+(paid?0:item.count)},now)}
      tx.create(batchRef,{id:batchId,editionId,companyId,companyNameSnapshot:authority.company.name,createdByUid:uid,registrationMode:'HR_ROSTER',attestedAt:now,status:paid?'READY_FOR_PAYMENT':'CONFIRMED',items:contracts.map(contract=>({eventId:contract.eventId,participantUserIds:contract.participantIds,amountPaise:contract.amountPaise})),itemCount:contracts.length,totalAmountPaise:total,currency:'INR',paymentResponsibility:{type:'COMPANY',companyId,batchId},paymentOrderId:null,idempotencyKey:key,fingerprint,registrationIds:contracts.map(contract=>contract.id),consentRequiredCount:0,consentAcceptedCount:0,consentDeclinedCount:0,failureReason:null,submittedAt:now,readyAt:now,createdAt:now,updatedAt:now,expiresAt})
      return {batchId,status:paid?'READY_FOR_PAYMENT':'CONFIRMED',totalAmountPaise:total}
    })}catch(error){throwSanitizedCallableError(error,'Unable to register HR employees.')}
  }
}

const activeStatus=(status:string)=>['PENDING_PAYMENT','CONFIRMED','PENDING_MEMBER_CONFIRMATION'].includes(status)
export async function claimHrEdition(database:Firestore,uid:string,mobile:string,editionId:string){
  return database.runTransaction(async tx=>{
    const claimRef=mobileClaimRef(database,editionId,mobile),editionRef=database.doc(`editions/${editionId}`)
    const claim=await tx.get(claimRef)
    if(!claim.exists)return false
    const data=claim.data()!
    if(data.claimedUid===uid)return false
    if(data.claimedUid!==null||data.editionId!==editionId||typeof data.companyId!=='string'||typeof data.employeeId!=='string'||typeof data.participantKey!=='string'||!isProvisionalParticipant(data.participantKey)||typeof data.tarangId!=='string')fail('HR claim data is invalid.')
    await requireTestAccess(database,editionId,[uid],tx)
    const user=await tx.get(database.doc(`users/${uid}`));requireEligibleGlobalUser(user,uid)
    if(user.data()?.mobileE164!==mobile)throw new HttpsError('permission-denied','Verified mobile mismatch.')
    const membershipRef=editionRef.collection('memberships').doc(uid)
    const memberDoc=await tx.get(membershipRef)
    if(memberDoc.exists)fail('Existing edition membership conflicts with reserved HR identity. Contact administration.')
    // Active pending company requests must be reviewed, not silently overwritten.
    const pending=await tx.get(editionRef.collection('companyRequestReservations').doc(uid))
    if(pending.exists)fail('Resolve your pending company request before claiming HR entries.')
    const account=editionRef.collection('companyAccounts').doc(data.companyId),rosterRef=account.collection('employeeRoster').doc(data.employeeId)
    const [roster,company,accountDoc,identity,linkReservation]=await Promise.all([tx.get(rosterRef),tx.get(database.doc(`companies/${data.companyId}`)),tx.get(account),tx.get(editionRef.collection('hrParticipantIdentities').doc(data.participantKey)),tx.get(account.collection('employeeUserReservations').doc(stableKey('user',uid)))])
    const employee=parseEmployee(roster,editionId,data.companyId)
    if(employee.mobile!==mobile.slice(3)||employee.linkedUserId!==null||linkReservation.exists||company.data()?.status!=='ACTIVE'||accountDoc.data()?.status!=='APPROVED'||identity.data()?.tarangId!==data.tarangId||identity.data()?.companyId!==data.companyId)fail('HR employee claim needs administrative review.')
    const records=await tx.get(editionRef.collection('eventRegistrations').where('participantIds','array-contains',data.participantKey))
    const entries=records.docs.filter(doc=>activeStatus(doc.data().status)).map(doc=>({ref:doc.ref,contract:parseRegistration(doc,editionId).contract}))
    if(entries.length>MAX_ACTIVE_UNCLAIMED)fail('HR claim exceeds the transfer limit.')
    const own=await tx.get(editionRef.collection('eventRegistrations').where('participantIds','array-contains',uid))
    if(own.docs.some(doc=>activeStatus(doc.data().status)))fail('Existing active registrations conflict with HR identity.')
    const eventIds=[...new Set(entries.map(entry=>entry.contract.eventId))]
    const counters=await Promise.all(eventIds.map(async eventId=>({eventId,old:await tx.get(participantCounterRef(database,editionId,eventId,data.participantKey)),next:await tx.get(participantCounterRef(database,editionId,eventId,uid))})))
    const batchIds=[...new Set(entries.map(entry=>entry.contract.paymentResponsibility.batchId!))]
    const batches=batchIds.length?await tx.getAll(...batchIds.map(batchId=>editionRef.collection('companyBatches').doc(batchId))):[]
    for(const batch of batches)if(batch.data()?.registrationMode!=='HR_ROSTER'||batch.data()?.companyId!==data.companyId)fail('HR batch claim state is invalid.')
    const now=Timestamp.now()
    for(const item of counters){const before={editionId,eventId:item.eventId,userId:data.participantKey},after={editionId,eventId:item.eventId,userId:uid};const value=readCounter(item.old,before),target=readCounter(item.next,after);if(target.heldEntries!==0||target.confirmedEntries!==0)fail('Participant counters conflict.');writeCounter(tx,item.next.ref,after,value,now);writeCounter(tx,item.old.ref,before,{heldEntries:0,confirmedEntries:0},now)}
    for(const entry of entries){
      const contract=entry.contract
      if(contract.companyId!==data.companyId||contract.origin!=='COMPANY'||!contract.participantIds.includes(data.participantKey))fail('HR registration claim state is invalid.')
      const replace=(ids:string[])=>ids.map(value=>value===data.participantKey?uid:value)
      tx.update(entry.ref,{participantIds:replace(contract.participantIds),confirmedParticipantIds:replace(contract.confirmedParticipantIds),pendingParticipantIds:replace(contract.pendingParticipantIds),updatedAt:now})
    }
    for(const batch of batches){
      const stored=batch.data()! 
      const items=(stored.items as {eventId:string;participantUserIds:string[];amountPaise:number}[]).map(item=>({...item,participantUserIds:item.participantUserIds.map(value=>value===data.participantKey?uid:value)}))
      tx.update(batch.ref,{items,updatedAt:now})
    }
    tx.create(membershipRef,{editionId,userId:uid,tarangId:data.tarangId,companyId:data.companyId,companyNameSnapshot:company.data()!.name,createdAt:now,updatedAt:now})
    tx.create(linkReservation.ref,{editionId,companyId:data.companyId,employeeId:data.employeeId,createdAt:now})
    tx.update(rosterRef,{linkedUserId:uid,linkedTarangId:data.tarangId,linkedByUid:uid,updatedAt:now})
    tx.update(claimRef,{claimedUid:uid,participantKey:uid,updatedAt:now})
    return true
  })
}
export function claimMyHrRegistrationsHandler(database:Firestore){
  return async(request:CallableRequest<unknown>)=>{
    const uid=requireAuthenticatedUid(request)
    if(!isRecord(request.data)||!hasExactFields(request.data,[]))throw new HttpsError('invalid-argument','No input expected.')
    const user=await database.doc(`users/${uid}`).get();requireEligibleGlobalUser(user,uid)
    const mobile=user.data()!.mobileE164
    if(request.auth?.token.phone_number!==mobile)throw new HttpsError('permission-denied','Verified phone authentication required.')
    const parent=mobileClaimRef(database,'unused',mobile).parent
    const claims=await parent.get()
    let claimed=0,needsReview=0
    for(const snapshot of claims.docs){
      if(snapshot.data().claimedUid===uid)continue
      try{if(await claimHrEdition(database,uid,mobile,snapshot.id))claimed++}catch{needsReview++}
    }
    return {claimed,needsReview}
  }
}
