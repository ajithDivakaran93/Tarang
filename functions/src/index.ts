import { getApps, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { onCall } from 'firebase-functions/v2/https'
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
