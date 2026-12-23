import { defineBoolean, defineSecret, defineString } from "firebase-functions/params"
import { cofeeParticipantCheckoutHandler } from "./cofeeParticipantCheckout"
import { onDocumentCreated, onDocumentWritten } from 'firebase-functions/v2/firestore'
import { enqueueEmailNotifications, signupIntents, editionJoinIntents, registrationIntents } from './emailNotifications'
import { submitHrRosterBatchHandler, claimMyHrRegistrationsHandler } from './hrRosterRegistrations'
import { importCompanyEmployeesHandler, listCompanyEmployeesHandler, linkCompanyEmployeeHandler } from './companyEmployeeRoster'
import { listCompanyDirectoryHandler } from './companyDirectory'
import { createAdminRegistrationListHandler, createAdminRegistrationRosterHandler } from './adminRegistrations'
import { createGroupRosterHandler } from './groupRosters'
import { createManageTestAccessHandler, createListMyTestEditionsHandler } from './testEditionAccess'
import { createGrantModelConsentHandler } from './modelRoles'
import { createSaveSharedQuotaHandler, createListSharedQuotasHandler } from './sharedCompanyQuota'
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
  createBulkEventHandler,
  createBulkEventPublishHandler,
  publishEditionEventHandler,
  updateEditionEventHandler,
} from './events'
import {
  cancelEventRegistrationHandler,
  createGroupEventRegistrationHandler,
  createCoordinatorGroupRegistrationHandler,
  createIndividualEventRegistrationHandler,
  listMyEventRegistrationsHandler,
  respondToGroupEventRegistrationHandler,
} from './eventRegistrations'
import { createExpireEventRegistrationsHandler } from './expireEventRegistrations'
import {
  acceptCompanyInvitationHandler,
  createCompanyBatchHandler,
  createCompanyInvitationHandler,
  getCompanyPortalHandler,
  listCompanyAccountsForAdminHandler,
  previewCompanyBatchHandler,
  requestCompanyAccountHandler,
  revokeCompanyInvitationHandler,
  reviewCompanyAccountHandler,
  verifyCompanyAssociateHandler,
  updateCompanyBatchHandler,
} from './companyPortal'
import {
  createExpireCompanyBatchesHandler,
  prepareCompanyBatchCheckoutHandler,
  respondToCompanyRegistrationConsentHandler,
  submitCompanyBatchHandler,
} from './companyBatchRegistrations'

import { prepareParticipantCheckoutHandler } from './participantCheckout'

import { getParticipantIdentityConfigurationHandler, saveParticipantIdentityConfigurationHandler } from './adminParticipantIdentity'

import { createBulkCompanyHandler } from './bulkCompanyImport'

import { createSetParticipantEligibilityHandler } from './genderEligibility'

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
export const requestCompanyAccount = onCall(callableOptions, requestCompanyAccountHandler(database))
export const reviewCompanyAccount = onCall(callableOptions, reviewCompanyAccountHandler(database))
export const listCompanyAccountsForAdmin = onCall(callableOptions, listCompanyAccountsForAdminHandler(database))
export const getCompanyPortal = onCall(callableOptions, getCompanyPortalHandler(database))
export const listCompanyDirectory = onCall(callableOptions, listCompanyDirectoryHandler(database))
export const importCompanyEmployees = onCall(callableOptions, importCompanyEmployeesHandler(database))
export const listCompanyEmployees = onCall(callableOptions, listCompanyEmployeesHandler(database))
export const linkCompanyEmployee = onCall(callableOptions, linkCompanyEmployeeHandler(database))
export const createCompanyInvitation = onCall(callableOptions, createCompanyInvitationHandler(database))
export const revokeCompanyInvitation = onCall(callableOptions, revokeCompanyInvitationHandler(database))
export const acceptCompanyInvitation = onCall(callableOptions, acceptCompanyInvitationHandler(database))
export const verifyCompanyAssociate = onCall(callableOptions, verifyCompanyAssociateHandler(database))
export const previewCompanyBatch = onCall(callableOptions, previewCompanyBatchHandler(database))
export const createCompanyBatch = onCall(callableOptions, createCompanyBatchHandler(database))
export const updateCompanyBatch = onCall(callableOptions, updateCompanyBatchHandler(database))
export const submitCompanyBatch = onCall(callableOptions, submitCompanyBatchHandler(database))
export const respondToCompanyRegistrationConsent = onCall(
  callableOptions,
  respondToCompanyRegistrationConsentHandler(database),
)
export const prepareCompanyBatchCheckout = onCall(
  callableOptions,
  prepareCompanyBatchCheckoutHandler(database),
)
export const expireCompanyBatchReservations = onSchedule(
  { region: 'us-central1', schedule: 'every 5 minutes' },
  async () => { await createExpireCompanyBatchesHandler(database)() },
)

export const prepareParticipantCheckout = onCall(callableOptions, prepareParticipantCheckoutHandler(database))

export const getParticipantIdentityConfiguration = onCall(callableOptions, getParticipantIdentityConfigurationHandler(database))
export const saveParticipantIdentityConfiguration = onCall(callableOptions, saveParticipantIdentityConfigurationHandler(database))

export const previewBulkCompanies = onCall({ ...callableOptions, timeoutSeconds: 120 }, createBulkCompanyHandler(database, true))
export const importBulkCompanies = onCall({ ...callableOptions, timeoutSeconds: 120 }, createBulkCompanyHandler(database, false))

export const previewBulkEvents = onCall({ ...callableOptions, timeoutSeconds: 120 }, createBulkEventHandler(database, true))
export const importBulkEvents = onCall({ ...callableOptions, timeoutSeconds: 120 }, createBulkEventHandler(database, false))
export const publishBulkEvents = onCall({ ...callableOptions, timeoutSeconds: 120 }, createBulkEventPublishHandler(database))

export const setParticipantEligibility = onCall(callableOptions, createSetParticipantEligibilityHandler(database))

export const grantModelConsent = onCall(callableOptions, createGrantModelConsentHandler(database))
export const saveSharedCompanyQuota = onCall(callableOptions, createSaveSharedQuotaHandler(database))
export const listSharedCompanyQuotas = onCall(callableOptions, createListSharedQuotasHandler(database))

export const manageTestEditionAccess = onCall(callableOptions, createManageTestAccessHandler(database))

export const createCoordinatorGroupRegistration = onCall(callableOptions, createCoordinatorGroupRegistrationHandler(database))
export const getGroupRoster = onCall(callableOptions, createGroupRosterHandler(database, false))
export const updateGroupRoster = onCall(callableOptions, createGroupRosterHandler(database, true))

export const listMyTestEditions = onCall(callableOptions, createListMyTestEditionsHandler(database))

export const listAdminRegistrations = onCall(callableOptions, createAdminRegistrationListHandler(database))
export const getAdminRegistrationRoster = onCall(callableOptions, createAdminRegistrationRosterHandler(database))

export const submitHrRosterBatch = onCall({...callableOptions,timeoutSeconds:120},submitHrRosterBatchHandler(database))
export const claimMyHrRegistrations = onCall({...callableOptions,timeoutSeconds:120},claimMyHrRegistrationsHandler(database))

 
// Queue only: delivery requires an independently configured, verified email provider.
export const queueSignupEmail = onDocumentWritten({ ...callableOptions, document: 'users/{uid}', retry: true }, async event => {
  await enqueueEmailNotifications(database, signupIntents(event.params.uid, event.data?.before.data(), event.data?.after.data()))
})
export const queueEditionJoinEmail = onDocumentCreated({ ...callableOptions, document: 'editions/{editionId}/memberships/{uid}', retry: true }, async event => {
  await enqueueEmailNotifications(database, editionJoinIntents(event.params.editionId, event.params.uid, event.data?.data()))
})
export const queueRegistrationEmail = onDocumentWritten({ ...callableOptions, document: 'editions/{editionId}/eventRegistrations/{registrationId}', retry: true }, async event => {
  await enqueueEmailNotifications(database, registrationIntents(event.params.editionId, event.params.registrationId, event.data?.before.data(), event.data?.after.data()))
})

// Explicitly disabled by default, constrained to one private test edition.
const cofeeSandboxEnabled = defineBoolean('COFEE_SANDBOX_ENABLED', { default: false })
const cofeeSandboxEdition = defineString('COFEE_SANDBOX_EDITION_ID', { default: '' })
const cofeeSandboxBranch = defineString('COFEE_SANDBOX_BRANCH_ID', { default: '' })
const cofeeSandboxPublishable = defineString('COFEE_SANDBOX_PUBLISHABLE_KEY', { default: '' })
const cofeeSandboxApiKey = defineSecret('COFEE_SANDBOX_API_KEY')
export const cofeeParticipantCheckout = onCall({ ...callableOptions, secrets: [cofeeSandboxApiKey], timeoutSeconds: 90 },
  cofeeParticipantCheckoutHandler(database, () => ({
    enabled: cofeeSandboxEnabled.value(), editionId: cofeeSandboxEdition.value(), branchId: cofeeSandboxBranch.value(),
    publishableKey: cofeeSandboxPublishable.value(), apiKey: cofeeSandboxEnabled.value() ? cofeeSandboxApiKey.value() : '',
  })))
