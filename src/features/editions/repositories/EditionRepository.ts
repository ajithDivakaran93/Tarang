import type { Edition, EditionInput, EditionStatus, EditionUpdateInput } from '../types/edition'

export interface EditionRepository {
  list(): Promise<Edition[]>
  getById(id: string): Promise<Edition | null>
  findByCode(code: string): Promise<Edition | null>
  create(input: EditionInput): Promise<Edition>
  update(id: string, input: EditionUpdateInput): Promise<Edition>
  transition(id: string, expectedStatus: EditionStatus, nextStatus: EditionStatus): Promise<Edition>
}
