import { FirebaseEventRegistrationRepository } from '../repositories/FirebaseEventRegistrationRepository'
import { EventRegistrationService } from './EventRegistrationService'

export const eventRegistrationService = new EventRegistrationService(new FirebaseEventRegistrationRepository())
