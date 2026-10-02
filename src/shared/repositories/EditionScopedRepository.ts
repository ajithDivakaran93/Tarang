import type { EditionScoped } from '@/shared/types/domain'

export interface EditionScopedRepository<T extends EditionScoped> {
  getById(editionId: string, id: string): Promise<T | null>
}
