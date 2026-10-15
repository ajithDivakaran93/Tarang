import type { Edition } from '../types/edition'

export interface PublicEditionRepository {
  listPublic(): Promise<Edition[]>
  getPublicById(id: string): Promise<Edition | null>
}
