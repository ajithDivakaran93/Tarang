import { getApps, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { onCall } from 'firebase-functions/v2/https'
import {
  createSubmitCompanyRequestHandler,
  createWithdrawCompanyRequestHandler,
} from './companyRequests'
import { createJoinEditionHandler } from './joinEdition'

const adminApp = getApps()[0] ?? initializeApp()
const database = getFirestore(adminApp)

export const joinEdition = onCall(createJoinEditionHandler(database))
export const submitCompanyRequest = onCall(createSubmitCompanyRequestHandler(database))
export const withdrawCompanyRequest = onCall(createWithdrawCompanyRequestHandler(database))
