import type { Edition } from '../types/edition'

export interface PublicEditionRepository {
  listTestProgrammes(): Promise<Edition[]>
  listPublic(): Promise<Edition[]>
  getPublicById(id: string): Promise<Edition | null>
}
