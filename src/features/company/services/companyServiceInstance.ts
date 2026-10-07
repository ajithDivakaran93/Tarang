import { FirestoreCompanyRepository } from '../repositories/FirestoreCompanyRepository'
import { CompanyService } from './CompanyService'

export const companyService = new CompanyService(new FirestoreCompanyRepository())
