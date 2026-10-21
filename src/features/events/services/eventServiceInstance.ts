import { FirestoreEventRepository } from '../repositories/FirestoreEventRepository'
import { EventService } from './EventService'

export const eventService = new EventService(new FirestoreEventRepository())
