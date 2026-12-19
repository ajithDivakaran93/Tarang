import { FieldPath, Timestamp, type Firestore, type DocumentSnapshot } from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { requireCompanyAuthority } from './companyPortal'
import { hasExactFields, isRecord, requireAuthenticatedUid, requireEligibleGlobalUser, throwSanitizedCallableError } from './backendValidation'
import { stableKey, requireMembership } from './eventRegistrationState'
import { requireTestAccess } from './testEditionAccess'
import { validateFirebaseIdentifier } from '../../src/features/membership/services/membershipValidation'
import { normalizeEmployeeRoster } from '../../src/features/companyPortal/services/employeeRosterValidation'
import type { EmployeeRosterImportResult, EmployeeRosterPage, EmployeeRosterRow } from '../../src/features/companyPortal/types/employeeRoster'

const PAGE_SIZE=100
const EMPLOYEE_FIELDS=['editionId','companyId','id','name','employeeNumber','mobile','linkedUserId','linkedTarangId','createdAt','createdByUid','updatedAt','linkedByUid'] as const
function id(value:unknown):string {
  if(typeof value!=='string'||validateFirebaseIdentifier(value,'Identifier'))throw new HttpsError('invalid-argument','Invalid identifier.')
  return value
}
function parseRequest(request:CallableRequest<unknown>,fields:string[]){
  const uid=requireAuthenticatedUid(request)
  if(!isRecord(request.data)||!hasExactFields(request.data,['editionId','companyId',...fields]))throw new HttpsError('invalid-argument','Invalid employee roster request.')
  return {uid,editionId:id(request.data.editionId),companyId:id(request.data.companyId),data:request.data}
}
function employeeId(employeeNumber:string){return stableKey('employee',employeeNumber)}
function mobileId(mobile:string){return stableKey('mobile',mobile)}
function userIdKey(uid:string){return stableKey('user',uid)}
function invalidRecord():never{throw new HttpsError('failed-precondition','Employee directory state is invalid.')}
export function parseEmployee(snapshot:DocumentSnapshot,editionId:string,companyId:string):EmployeeRosterRow{
  const data=snapshot.data()
  if(!data||!(hasExactFields(data,EMPLOYEE_FIELDS)||hasExactFields(data,[...EMPLOYEE_FIELDS,'gender']))||data.editionId!==editionId||data.companyId!==companyId||data.id!==snapshot.id||!(data.createdAt instanceof Timestamp)||!(data.updatedAt instanceof Timestamp))return invalidRecord()
  let normalized
  try { normalized=normalizeEmployeeRoster([{name:data.name,employeeNumber:data.employeeNumber,mobile:data.mobile,gender:data.gender}])[0] } catch { return invalidRecord() }
  if(employeeId(normalized.employeeNumber)!==snapshot.id||normalized.name!==data.name||normalized.employeeNumber!==data.employeeNumber||normalized.mobile!==data.mobile) return invalidRecord()
  if(!((data.linkedUserId===null&&data.linkedTarangId===null)||(typeof data.linkedUserId==='string'&&typeof data.linkedTarangId==='string')))return invalidRecord()
  return {id:snapshot.id,...normalized,linkedUserId:data.linkedUserId,linkedTarangId:data.linkedTarangId}
}
function reservationMatches(snapshot:DocumentSnapshot,editionId:string,companyId:string,employee:string){
  const data=snapshot.data()
  return !!data&&data.editionId===editionId&&data.companyId===companyId&&data.employeeId===employee
}
export function importCompanyEmployeesHandler(database:Firestore){
  return async(request:CallableRequest<unknown>):Promise<EmployeeRosterImportResult>=>{
    const {uid,editionId,companyId,data}=parseRequest(request,['employees'])
    let rows
    try {rows=normalizeEmployeeRoster(data.employees)}catch(error){throw new HttpsError('invalid-argument',error instanceof Error?error.message:'Invalid employee details.')}
    try{
      return await database.runTransaction(async transaction=>{
        await requireCompanyAuthority(transaction,database,editionId,companyId,uid)
        const account=database.doc(`editions/${editionId}/companyAccounts/${companyId}`)
        const employeeRefs=rows.map(row=>account.collection('employeeRoster').doc(employeeId(row.employeeNumber)))
        const mobileRefs=rows.map(row=>account.collection('employeeMobileReservations').doc(mobileId(row.mobile)))
        const snapshots=await transaction.getAll(...employeeRefs,...mobileRefs)
        const existing=snapshots.slice(0,rows.length),mobiles=snapshots.slice(rows.length)
        const newIndexes:number[]=[]
        const enrichIndexes:number[]=[]
        for(let i=0;i<rows.length;i++){
          const row=rows[i]
          if(existing[i].exists){
            const saved=parseEmployee(existing[i],editionId,companyId)
            if(saved.name!==row.name||saved.mobile!==row.mobile||!reservationMatches(mobiles[i],editionId,companyId,saved.id)||(saved.gender&&row.gender&&saved.gender!==row.gender)) throw new HttpsError('already-exists','Employee number or mobile conflicts with existing row '+(i+1)+'.')
            if(!saved.gender&&row.gender)enrichIndexes.push(i)
          }else{
            if(mobiles[i].exists)throw new HttpsError('already-exists','Mobile already exists for row '+(i+1)+'.')
            newIndexes.push(i)
          }
        }
        const now=Timestamp.now()
        for(const i of enrichIndexes)transaction.update(employeeRefs[i],{gender:rows[i].gender,updatedAt:now})
        for(const i of newIndexes){
          const employee=employeeRefs[i].id
          transaction.create(employeeRefs[i],{editionId,companyId,id:employee,...rows[i],linkedUserId:null,linkedTarangId:null,createdAt:now,createdByUid:uid,updatedAt:now,linkedByUid:null})
          transaction.create(mobileRefs[i],{editionId,companyId,employeeId:employee,createdAt:now})
        }
        return {created:newIndexes.length,unchanged:rows.length-newIndexes.length-enrichIndexes.length,...(enrichIndexes.length?{updated:enrichIndexes.length}:{})}
      })
    }catch(error){throwSanitizedCallableError(error,'Unable to save employee roster.')}
  }
}
export function listCompanyEmployeesHandler(database:Firestore){
  return async(request:CallableRequest<unknown>):Promise<EmployeeRosterPage>=>{
    const {uid,editionId,companyId,data}=parseRequest(request,['cursor'])
    const cursor=data.cursor===null?null:id(data.cursor)
    try{
      return await database.runTransaction(async transaction=>{
        await requireCompanyAuthority(transaction,database,editionId,companyId,uid)
        const base=database.collection(`editions/${editionId}/companyAccounts/${companyId}/employeeRoster`).orderBy(FieldPath.documentId())
        const result=await transaction.get((cursor?base.startAfter(cursor):base).limit(PAGE_SIZE+1))
        const docs=result.docs.slice(0,PAGE_SIZE)
        return {employees:docs.map(doc=>parseEmployee(doc,editionId,companyId)),nextCursor:result.size>PAGE_SIZE?docs[docs.length-1].id:null}
      })
    }catch(error){throwSanitizedCallableError(error,'Unable to load employee roster.')}
  }
}
export function linkCompanyEmployeeHandler(database:Firestore){
  return async(request:CallableRequest<unknown>)=>{
    const {uid,editionId,companyId,data}=parseRequest(request,['employeeId','userId'])
    const employee=id(data.employeeId),target=id(data.userId)
    try{
      return await database.runTransaction(async transaction=>{
        await requireCompanyAuthority(transaction,database,editionId,companyId,uid)
        const account=database.doc(`editions/${editionId}/companyAccounts/${companyId}`)
        const ref=account.collection('employeeRoster').doc(employee)
        const reservation=account.collection('employeeUserReservations').doc(userIdKey(target))
        const [stored,membershipDoc,existingLink]=await Promise.all([transaction.get(ref),transaction.get(database.doc(`editions/${editionId}/memberships/${target}`)),transaction.get(reservation)])
        const row=parseEmployee(stored,editionId,companyId)
        if(!membershipDoc.exists||membershipDoc.data()?.companyId!==companyId)throw new HttpsError('permission-denied','Select an eligible member of this company.')
        const member=requireMembership(membershipDoc,editionId,target)
        await requireTestAccess(database,editionId,[target],transaction)
        const user=await transaction.get(database.doc(`users/${target}`))
        requireEligibleGlobalUser(user,target)
        if(user.data()?.mobileE164!=='+91'+row.mobile)throw new HttpsError('failed-precondition','The employee mobile must match the selected participant’s verified mobile.')
        if(row.linkedUserId!==null){
          if(row.linkedUserId===target&&row.linkedTarangId===member.tarangId&&reservationMatches(existingLink,editionId,companyId,employee))return {employeeId:employee,linkedTarangId:member.tarangId}
          throw new HttpsError('already-exists','Employee is already linked.')
        }
        if(existingLink.exists)throw new HttpsError('already-exists','Participant is already linked to another employee.')
        const now=Timestamp.now()
        transaction.create(reservation,{editionId,companyId,employeeId:employee,createdAt:now})
        transaction.update(ref,{linkedUserId:target,linkedTarangId:member.tarangId,linkedByUid:uid,updatedAt:now})
        return {employeeId:employee,linkedTarangId:member.tarangId}
      })
    }catch(error){throwSanitizedCallableError(error,'Unable to link employee.')}
  }
}
