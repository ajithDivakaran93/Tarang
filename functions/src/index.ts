import { getApps, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { onCall } from 'firebase-functions/v2/https'
import { createJoinEditionHandler } from './joinEdition'

const adminApp = getApps()[0] ?? initializeApp()

export const joinEdition = onCall(createJoinEditionHandler(getFirestore(adminApp)))
