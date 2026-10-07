import type { User } from 'firebase/auth'
import { describe, expect, it, vi } from 'vitest'
import { FirebaseClaimAdminAuthorizationService } from './adminAuthorization'

function userWithClaims(claims: Record<string, unknown>) {
  return { getIdTokenResult: vi.fn().mockResolvedValue({ claims }) } as unknown as User
}

describe('FirebaseClaimAdminAuthorizationService', () => {
  it('allows only an explicit boolean admin claim', async () => {
    const service = new FirebaseClaimAdminAuthorizationService()
    await expect(service.isAdmin(userWithClaims({ admin: true }))).resolves.toBe(true)
    await expect(service.isAdmin(userWithClaims({ admin: 'true' }))).resolves.toBe(false)
    await expect(service.isAdmin(userWithClaims({}))).resolves.toBe(false)
  })
})
