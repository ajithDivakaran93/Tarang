import { Timestamp } from 'firebase/firestore'
import { describe, expect, it } from 'vitest'
import type { GlobalUserRepository } from '../repositories/GlobalUserRepository'
import type { GlobalProfileInput, GlobalUser, VerifiedAuthIdentity } from '../types/globalUser'
import { GlobalUserService, normalizeProfileInput } from './globalUserService'

class MemoryGlobalUserRepository implements GlobalUserRepository {
  readonly users = new Map<string, GlobalUser>()
  createCount = 0

  async resolveOrCreate(identity: VerifiedAuthIdentity): Promise<GlobalUser> {
    const existing = this.users.get(identity.uid)
    if (existing) return existing
    if (!identity.phoneNumber) throw new Error('verified phone required')
    const now = Timestamp.now()
    const user: GlobalUser = { uid: identity.uid, mobileE164: identity.phoneNumber, mobileVerified: true, fullName: null, email: null, status: 'ACTIVE', profileCompleted: false, createdAt: now, updatedAt: now }
    this.users.set(identity.uid, user)
    this.createCount += 1
    return user
  }

  async updateProfile(uid: string, profile: GlobalProfileInput): Promise<GlobalUser> {
    const existing = this.users.get(uid)
    if (!existing) throw new Error('missing user')
    const updated = { ...existing, ...profile, profileCompleted: true, updatedAt: Timestamp.now() }
    this.users.set(uid, updated)
    return updated
  }
}

describe('GlobalUserService', () => {
  it('creates a minimal user on first resolution', async () => {
    const repository = new MemoryGlobalUserRepository()
    const user = await new GlobalUserService(repository).resolve({ uid: 'user-a', phoneNumber: '+919876543210' })
    expect(user).toMatchObject({ uid: 'user-a', mobileE164: '+919876543210', mobileVerified: true, fullName: null, email: null, status: 'ACTIVE', profileCompleted: false })
    expect(repository.createCount).toBe(1)
  })

  it('returns the existing user without recreating it', async () => {
    const repository = new MemoryGlobalUserRepository()
    const service = new GlobalUserService(repository)
    const first = await service.resolve({ uid: 'user-a', phoneNumber: '+919876543210' })
    const second = await service.resolve({ uid: 'user-a', phoneNumber: '+919876543210' })
    expect(second).toBe(first)
    expect(repository.createCount).toBe(1)
  })

  it('normalizes and completes a profile while preserving creation data', async () => {
    const repository = new MemoryGlobalUserRepository()
    const service = new GlobalUserService(repository)
    const original = await service.resolve({ uid: 'user-a', phoneNumber: '+919876543210' })
    const updated = await service.completeProfile('user-a', '  Ajith   Divakaran ', ' AJITH@EXAMPLE.COM ', 'MALE')
    expect(updated).toMatchObject({ fullName: 'Ajith Divakaran', email: 'ajith@example.com', profileCompleted: true })
    expect(updated.createdAt).toEqual(original.createdAt)
  })
})

describe('normalizeProfileInput', () => {
  it('rejects blank names and invalid or missing mandatory email', () => {
    expect(() => normalizeProfileInput('   ', '', 'MALE')).toThrow('full name')
    expect(() => normalizeProfileInput('Ajith', 'invalid', 'MALE')).toThrow('valid email')
    expect(() => normalizeProfileInput('Ajith', '', 'FEMALE')).toThrow('email address')
    expect(normalizeProfileInput('Ajith', 'Ajith@example.com', 'FEMALE').gender).toBe('FEMALE')
  })
})
