import { FirestoreEditionRepository } from '../repositories/FirestoreEditionRepository'
import { EditionService } from './EditionService'

export const editionService = new EditionService(new FirestoreEditionRepository())
