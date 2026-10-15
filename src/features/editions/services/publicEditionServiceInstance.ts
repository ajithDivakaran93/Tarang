import { FirestoreEditionRepository } from '../repositories/FirestoreEditionRepository'
import { PublicEditionService } from './PublicEditionService'

export const publicEditionService = new PublicEditionService(new FirestoreEditionRepository())
