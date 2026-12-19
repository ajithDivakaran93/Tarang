export const GENDERS = ['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY'] as const
export type Gender = (typeof GENDERS)[number]
export function isGender(value: unknown): value is Gender {
  return typeof value === 'string' && GENDERS.some(gender => gender === value)
}
export function genderCategory(value: unknown): 'MEN' | 'WOMEN' | 'UNSPECIFIED' {
  return value === 'MALE' ? 'MEN' : value === 'FEMALE' ? 'WOMEN' : 'UNSPECIFIED'
}
