export const EDITION_STATUSES = [
  'DRAFT',
  'CONFIGURATION',
  'REGISTRATION_OPEN',
  'REGISTRATION_CLOSED',
  'LIVE',
  'RESULT_FINALIZATION',
  'COMPLETED',
  'ARCHIVED',
] as const

export type EditionStatus = (typeof EDITION_STATUSES)[number]

export interface EditionBranding {
  title: string | null
  subtitle: string | null
  logoUrl: string | null
}

export interface EditionFeatureFlags {
  companyPortal: boolean
  submissions: boolean
  whatsapp: boolean
  certificates: boolean
  publicLeaderboard: boolean
  qr: boolean
}

export interface Edition {
  id: string
  name: string
  code: string
  seasonLabel: string | null
  status: EditionStatus
  startDate: Date | null
  endDate: Date | null
  registrationOpenAt: Date | null
  registrationCloseAt: Date | null
  isTest?: boolean
  isPublic: boolean
  isFeatured: boolean
  branding: EditionBranding
  featureFlags: EditionFeatureFlags
  createdAt: Date
  updatedAt: Date
}

export interface EditionInput {
  name: string
  code: string
  seasonLabel: string
  startDate: Date | null
  endDate: Date | null
  registrationOpenAt: Date | null
  registrationCloseAt: Date | null
  isTest?: boolean
  isPublic: boolean
  isFeatured: boolean
  branding: {
    title: string
    subtitle: string
    logoUrl: string
  }
  featureFlags: EditionFeatureFlags
}

export type EditionUpdateInput = Omit<EditionInput, 'code'>

export const DEFAULT_EDITION_FEATURE_FLAGS: EditionFeatureFlags = {
  companyPortal: false,
  submissions: false,
  whatsapp: false,
  certificates: false,
  publicLeaderboard: false,
  qr: false,
}
