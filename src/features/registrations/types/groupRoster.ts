export interface GroupRosterMember {
  name: string
  employeeNumber: string
  mobile: string
}
export interface GroupRoster {
  members: GroupRosterMember[]
  revision: number
  minParticipants: number
  maxParticipants: number
  editable: boolean
  complete: boolean
}
export function normalizeGroupRoster(value: unknown): GroupRosterMember[] {
  if (!Array.isArray(value) || value.length > 49) throw new Error('A group supports up to 49 additional members.')
  const members = value.map((row: unknown) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Invalid member details.')
    const data = row as Record<string, unknown>
    if (Object.keys(data).length !== 3 || typeof data.name !== 'string' || typeof data.employeeNumber !== 'string' || typeof data.mobile !== 'string') throw new Error('Name, employee number and mobile are required.')
    const name = data.name.trim(); const employeeNumber = data.employeeNumber.trim().toUpperCase()
    const mobile = data.mobile.trim().replace(/[\s-]/g, '').replace(/^\+91(?=[6-9]\d{9}$)/, '')
    if (!name || name.length > 120 || !employeeNumber || employeeNumber.length > 60 || !/^[6-9]\d{9}$/.test(mobile)) throw new Error('Enter a name, employee number and valid Indian mobile number for each member.')
    return { name, employeeNumber, mobile }
  })
  if (new Set(members.map(m => m.employeeNumber)).size !== members.length || new Set(members.map(m => m.mobile)).size !== members.length) throw new Error('Employee numbers and mobile numbers must be unique within the group.')
  return members
}
