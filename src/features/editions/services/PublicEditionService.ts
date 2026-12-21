import type { PublicEditionRepository } from '../repositories/PublicEditionRepository'
import type { Edition } from '../types/edition'

export interface PublicEditionDiscovery {
  featuredEdition: Edition | null
  editions: Edition[]
}

function publicEditionSort(left: Edition, right: Edition) {
  const leftDate = left.startDate?.getTime() ?? left.updatedAt.getTime()
  const rightDate = right.startDate?.getTime() ?? right.updatedAt.getTime()
  return rightDate - leftDate
    || left.name.localeCompare(right.name)
    || left.id.localeCompare(right.id)
}

export function selectFeaturedEdition(editions: Edition[]) {
  return editions.find((edition) => edition.isPublic && edition.isFeatured) ?? null
}

export function isValidEditionDocumentId(id: string) {
  return id.length > 0
    && id.length <= 128
    && id !== '.'
    && id !== '..'
    && !/[/\s]/.test(id)
}

export function isPublicTestProgramme(edition: Edition) {
  return edition.isTest === true && edition.status === 'REGISTRATION_OPEN'
}

export function isBrowsableProgramme(edition: Edition) {
  return (edition.isPublic && !edition.isTest) || isPublicTestProgramme(edition)
}

export class PublicEditionService {
  constructor(private readonly repository: PublicEditionRepository) {}

  async discover(includeTestProgrammes = false): Promise<PublicEditionDiscovery> {
    const editions = (await this.repository.listPublic())
      .filter((edition) => edition.isPublic && !edition.isTest)
      .sort(publicEditionSort)
    const tests = includeTestProgrammes
      ? (await this.repository.listTestProgrammes()).filter(isPublicTestProgramme).sort(publicEditionSort)
      : []
    return { featuredEdition: selectFeaturedEdition(editions), editions: [...editions, ...tests] }
  }

  async getById(id: string) {
    if (!isValidEditionDocumentId(id)) return null
    const edition = await this.repository.getPublicById(id)
    return edition && (edition.isPublic || edition.isTest === true) ? edition : null
  }
}
