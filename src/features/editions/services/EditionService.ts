import type { EditionRepository } from '../repositories/EditionRepository'
import type { EditionInput, EditionStatus, EditionUpdateInput } from '../types/edition'
import { assertAllowedEditionTransition } from './editionLifecycle'
import { hasEditionValidationErrors, normalizeEditionCode, validateEditionInput } from './editionValidation'

export class EditionValidationError extends Error {
  constructor(public readonly fields: ReturnType<typeof validateEditionInput>) {
    super('Review the highlighted edition fields.')
  }
}

export class EditionService {
  constructor(private readonly repository: EditionRepository) {}

  list() {
    return this.repository.list()
  }

  getById(id: string) {
    return this.repository.getById(id)
  }

  async create(input: EditionInput) {
    const normalized = { ...input, code: normalizeEditionCode(input.code) }
    const errors = validateEditionInput(normalized)
    if (hasEditionValidationErrors(errors)) throw new EditionValidationError(errors)
    if (await this.repository.findByCode(normalized.code)) {
      throw new EditionValidationError({ code: 'An edition with this code already exists.' })
    }
    return this.repository.create(normalized)
  }

  async update(id: string, input: EditionUpdateInput) {
    const errors = validateEditionInput(input)
    if (hasEditionValidationErrors(errors)) throw new EditionValidationError(errors)
    return this.repository.update(id, input)
  }

  async transition(id: string, currentStatus: EditionStatus, nextStatus: EditionStatus) {
    assertAllowedEditionTransition(currentStatus, nextStatus)
    return this.repository.transition(id, currentStatus, nextStatus)
  }
}
