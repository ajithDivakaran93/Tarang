import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase/client'
import type { EmployeeRosterInput,EmployeeRosterPage,EmployeeRosterImportResult } from '../types/employeeRoster'

export const employeeRosterService={
  list(editionId:string,companyId:string,cursor:string|null){
    return httpsCallable<{editionId:string;companyId:string;cursor:string|null},EmployeeRosterPage>(functions,'listCompanyEmployees')({editionId,companyId,cursor}).then(result=>result.data)
  },
  save(editionId:string,companyId:string,employees:EmployeeRosterInput[]){
    return httpsCallable<{editionId:string;companyId:string;employees:EmployeeRosterInput[]},EmployeeRosterImportResult>(functions,'importCompanyEmployees')({editionId,companyId,employees}).then(result=>result.data)
  },
  link(editionId:string,companyId:string,employeeId:string,userId:string){
    return httpsCallable<{editionId:string;companyId:string;employeeId:string;userId:string},{employeeId:string;linkedTarangId:string}>(functions,'linkCompanyEmployee')({editionId,companyId,employeeId,userId}).then(result=>result.data)
  },
}
