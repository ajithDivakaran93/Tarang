import { FirestoreParticipantRegistrationRepository } from '../repositories/FirestoreParticipantRegistrationRepository'
import { ParticipantRegistrationService } from './ParticipantRegistrationService'

export const participantRegistrationService = new ParticipantRegistrationService(
  new FirestoreParticipantRegistrationRepository(),
)
