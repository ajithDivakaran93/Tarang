import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  Timestamp,
  where,
  type DocumentData,
} from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { FirebaseError } from 'firebase/app'
import { firestore, functions } from '@/lib/firebase'
import {
  CompanyNameConflictRepositoryError,
  type CompanyRepository,
} from './CompanyRepository'
import type { Company, CompanyInput, CompanyStatus } from '../types/company'

function mapCompany(data: DocumentData): Company {
  return {
    ...data,
    createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate() : new Date(0),
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : new Date(0),
  } as Company
}

function throwCallableError(error: unknown): never {
  if (error instanceof FirebaseError && error.code === 'functions/already-exists') {
    throw new CompanyNameConflictRepositoryError()
  }
  throw error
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
    try {
      const call = httpsCallable<CompanyInput, { companyId: string }>(functions, 'createCompanyMaster')
      const response = await call({
        name: input.name,
        shortName: input.shortName,
        website: input.website,
      })
      return (await this.getById(response.data.companyId)) as Company
    } catch (error) {
      throwCallableError(error)
    }
  }

  async update(id: string, input: CompanyInput & { normalizedName: string }) {
    try {
      const call = httpsCallable<CompanyInput & { companyId: string }, { companyId: string }>(
        functions,
        'updateCompanyMaster',
      )
      const response = await call({
        companyId: id,
        name: input.name,
        shortName: input.shortName,
        website: input.website,
      })
      return (await this.getById(response.data.companyId)) as Company
    } catch (error) {
      throwCallableError(error)
    }
  }

  async setStatus(id: string, status: CompanyStatus) {
    const call = httpsCallable<{ companyId: string; status: CompanyStatus }, { companyId: string }>(
      functions,
      'setCompanyMasterStatus',
    )
    const response = await call({ companyId: id, status })
    return (await this.getById(response.data.companyId)) as Company
  }
}
