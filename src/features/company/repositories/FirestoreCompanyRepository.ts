import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore'
import { firestore } from '@/lib/firebase'
import type { CompanyRepository } from './CompanyRepository'
import type { Company, CompanyInput, CompanyStatus } from '../types/company'

function nullable(value: string) {
  const trimmed = value.trim()
  return trimmed || null
}

function mapCompany(data: DocumentData): Company {
  return {
    ...data,
    createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate() : new Date(0),
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : new Date(0),
  } as Company
}

function editableData(input: CompanyInput & { normalizedName: string }) {
  return {
    name: input.name.trim(),
    normalizedName: input.normalizedName,
    shortName: nullable(input.shortName),
    website: nullable(input.website),
  }
}

export class FirestoreCompanyRepository implements CompanyRepository {
  private readonly collection = collection(firestore, 'companies')

  async list() {
    const snapshot = await getDocs(query(this.collection, orderBy('normalizedName')))
    return snapshot.docs.map((item) => mapCompany(item.data()))
  }

  async getById(id: string) {
    const snapshot = await getDoc(doc(this.collection, id))
    return snapshot.exists() ? mapCompany(snapshot.data()) : null
  }

  async findByNormalizedName(normalizedName: string) {
    const snapshot = await getDocs(query(this.collection, where('normalizedName', '==', normalizedName), limit(1)))
    return snapshot.empty ? null : mapCompany(snapshot.docs[0].data())
  }

  async create(input: CompanyInput & { normalizedName: string }) {
    const reference = doc(this.collection)
    await setDoc(reference, {
      id: reference.id,
      ...editableData(input),
      status: 'ACTIVE',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return (await this.getById(reference.id)) as Company
  }

  async update(id: string, input: CompanyInput & { normalizedName: string }) {
    await updateDoc(doc(this.collection, id), { ...editableData(input), updatedAt: serverTimestamp() })
    return (await this.getById(id)) as Company
  }

  async setStatus(id: string, status: CompanyStatus) {
    await updateDoc(doc(this.collection, id), { status, updatedAt: serverTimestamp() })
    return (await this.getById(id)) as Company
  }
}
