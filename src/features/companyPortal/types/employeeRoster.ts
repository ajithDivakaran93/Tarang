export interface EmployeeRosterInput {
  name: string
  employeeNumber: string
  mobile: string
}
export interface EmployeeRosterRow extends EmployeeRosterInput {
  id: string
  linkedUserId: string | null
  linkedTarangId: string | null
}
export interface EmployeeRosterPage {
  employees: EmployeeRosterRow[]
  nextCursor: string | null
}
export interface EmployeeRosterImportResult { created: number; unchanged: number }
