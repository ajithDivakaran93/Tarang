import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore'
import { firestore } from '@/lib/firebase'
import type { EditionRepository } from './EditionRepository'
import type { Edition, EditionInput, EditionStatus, EditionUpdateInput } from '../types/edition'

function nullable(value: string) {
  const trimmed = value.trim()
  return trimmed || null
}

function toDate(value: unknown) {
  return value instanceof Timestamp ? value.toDate() : null
}

function mapEdition(data: DocumentData): Edition {
  return {
    ...data,
    startDate: toDate(data.startDate),
    endDate: toDate(data.endDate),
    registrationOpenAt: toDate(data.registrationOpenAt),
    registrationCloseAt: toDate(data.registrationCloseAt),
    createdAt: toDate(data.createdAt) ?? new Date(0),
    updatedAt: toDate(data.updatedAt) ?? new Date(0),
  } as Edition
}

function editableData(input: EditionInput | EditionUpdateInput) {
  return {
    name: input.name.trim(),
    seasonLabel: nullable(input.seasonLabel),
    startDate: input.startDate ? Timestamp.fromDate(input.startDate) : null,
    endDate: input.endDate ? Timestamp.fromDate(input.endDate) : null,
    registrationOpenAt: input.registrationOpenAt ? Timestamp.fromDate(input.registrationOpenAt) : null,
    registrationCloseAt: input.registrationCloseAt ? Timestamp.fromDate(input.registrationCloseAt) : null,
    isPublic: input.isPublic,
    isFeatured: input.isFeatured,
    branding: {
      title: nullable(input.branding.title),
      subtitle: nullable(input.branding.subtitle),
      logoUrl: nullable(input.branding.logoUrl),
    },
    featureFlags: input.featureFlags,
  }
}

export class FirestoreEditionRepository implements EditionRepository {
  private readonly collection = collection(firestore, 'editions')

  async list() {
    const snapshot = await getDocs(query(this.collection, orderBy('updatedAt', 'desc')))
    return snapshot.docs.map((item) => mapEdition(item.data()))
  }

  async getById(id: string) {
    const snapshot = await getDoc(doc(this.collection, id))
    return snapshot.exists() ? mapEdition(snapshot.data()) : null
  }

  async findByCode(code: string) {
    const snapshot = await getDocs(query(this.collection, where('code', '==', code), limit(1)))
    return snapshot.empty ? null : mapEdition(snapshot.docs[0].data())
  }

  async create(input: EditionInput) {
    const reference = doc(this.collection)
    await setDoc(reference, {
      id: reference.id,
      ...editableData(input),
      code: input.code,
      status: 'DRAFT',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return (await this.getById(reference.id)) as Edition
  }

  async update(id: string, input: EditionUpdateInput) {
    await updateDoc(doc(this.collection, id), { ...editableData(input), updatedAt: serverTimestamp() })
    return (await this.getById(id)) as Edition
  }

  async transition(id: string, expectedStatus: EditionStatus, nextStatus: EditionStatus) {
    const reference = doc(this.collection, id)
    await runTransaction(firestore, async (transaction) => {
      const snapshot = await transaction.get(reference)
      if (!snapshot.exists()) throw new Error('Edition not found.')
      if (snapshot.data().status !== expectedStatus) throw new Error('Edition status changed. Refresh before continuing.')
      transaction.update(reference, { status: nextStatus, updatedAt: serverTimestamp() })
    })
    return (await this.getById(id)) as Edition
  }
}
