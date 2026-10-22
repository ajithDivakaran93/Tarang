import { getApps, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { onCall } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import {
  createSubmitCompanyRequestHandler,
  createWithdrawCompanyRequestHandler,
} from './companyRequests'
import { createResolveCompanyRequestHandler } from './companyRequestResolution'
import {
  createCompanyMasterHandler,
  setCompanyMasterStatusHandler,
  updateCompanyMasterHandler,
} from './companyMaster'
import { createJoinEditionHandler } from './joinEdition'
import {
  createEditionEventHandler,
  publishEditionEventHandler,
  updateEditionEventHandler,
} from './events'
import {
  cancelEventRegistrationHandler,
  createGroupEventRegistrationHandler,
  createIndividualEventRegistrationHandler,
  listMyEventRegistrationsHandler,
  respondToGroupEventRegistrationHandler,
} from './eventRegistrations'
import { createExpireEventRegistrationsHandler } from './expireEventRegistrations'

const adminApp = getApps()[0] ?? initializeApp()
const database = getFirestore(adminApp)
const callableOptions = { region: 'us-central1' as const }

export const joinEdition = onCall(callableOptions, createJoinEditionHandler(database))
export const submitCompanyRequest = onCall(
  callableOptions,
  createSubmitCompanyRequestHandler(database),
)
export const withdrawCompanyRequest = onCall(
  callableOptions,
  createWithdrawCompanyRequestHandler(database),
)
export const resolveCompanyRequest = onCall(
  callableOptions,
  createResolveCompanyRequestHandler(database),
)
export const createCompanyMaster = onCall(callableOptions, createCompanyMasterHandler(database))
export const updateCompanyMaster = onCall(callableOptions, updateCompanyMasterHandler(database))
export const setCompanyMasterStatus = onCall(
  callableOptions,
  setCompanyMasterStatusHandler(database),
)
export const createEditionEvent = onCall(callableOptions, createEditionEventHandler(database))
export const updateEditionEvent = onCall(callableOptions, updateEditionEventHandler(database))
export const publishEditionEvent = onCall(callableOptions, publishEditionEventHandler(database))
export const createIndividualEventRegistration = onCall(
  callableOptions,
  createIndividualEventRegistrationHandler(database),
)
export const createGroupEventRegistration = onCall(
  callableOptions,
  createGroupEventRegistrationHandler(database),
)
export const respondToGroupEventRegistration = onCall(
  callableOptions,
  respondToGroupEventRegistrationHandler(database),
)
export const cancelEventRegistration = onCall(
  callableOptions,
  cancelEventRegistrationHandler(database),
)
export const listMyEventRegistrations = onCall(
  callableOptions,
  listMyEventRegistrationsHandler(database),
)
export const expireEventRegistrationReservations = onSchedule(
  { region: 'us-central1', schedule: 'every 5 minutes' },
  async () => { await createExpireEventRegistrationsHandler(database)() },
)
