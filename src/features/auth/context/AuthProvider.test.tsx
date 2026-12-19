import { act, fireEvent, render, screen } from '@testing-library/react'
import { Timestamp } from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { describe, expect, it, vi } from 'vitest'
import type { AuthSessionService } from '../services/authSessionService'
import type { GlobalUserServiceContract } from '../services/globalUserService'
import type { GlobalUser } from '../types/globalUser'
import { useAuth } from '../hooks/useAuth'
import { AuthProvider } from './AuthProvider'

class FakeSessionService implements AuthSessionService {
  listener: ((user: User | null) => void) | null = null
  logout = vi.fn(async () => {})
  subscribe(listener: (user: User | null) => void) { this.listener = listener; return vi.fn() }
  emit(user: User | null) { this.listener?.(user) }
}

const firebaseUser = { uid: 'user-a', phoneNumber: '+919876543210' } as User
const globalUser: GlobalUser = { uid: 'user-a', mobileE164: '+919876543210', mobileVerified: true, fullName: null, email: null, status: 'ACTIVE', profileCompleted: false, createdAt: Timestamp.now(), updatedAt: Timestamp.now() }

function Probe() {
  const { session, logout } = useAuth()
  return <><span>{session.status}</span><button onClick={() => void logout()}>Logout</button></>
}

describe('AuthProvider', () => {
  it('restores auth, resolves the global user, and exposes logout', async () => {
    const sessionService = new FakeSessionService()
    const globalUserService: GlobalUserServiceContract = { resolve: vi.fn(async () => globalUser), completeProfile: vi.fn() }
    render(<AuthProvider sessionService={sessionService} globalUserService={globalUserService} claimHrEntries={async()=>({claimed:0,needsReview:0})}><Probe /></AuthProvider>)
    expect(screen.getByText('AUTH_LOADING')).toBeInTheDocument()

    await act(async () => sessionService.emit(firebaseUser))
    expect(await screen.findByText('PROFILE_INCOMPLETE')).toBeInTheDocument()
    expect(globalUserService.resolve).toHaveBeenCalledWith({ uid: 'user-a', phoneNumber: '+919876543210' })

    fireEvent.click(screen.getByRole('button', { name: 'Logout' }))
    expect(sessionService.logout).toHaveBeenCalledOnce()
  })

  it('moves to unauthenticated after a restored empty session', async () => {
    const sessionService = new FakeSessionService()
    const globalUserService: GlobalUserServiceContract = { resolve: vi.fn(), completeProfile: vi.fn() }
    render(<AuthProvider sessionService={sessionService} globalUserService={globalUserService} claimHrEntries={async()=>({claimed:0,needsReview:0})}><Probe /></AuthProvider>)
    await act(async () => sessionService.emit(null))
    expect(screen.getByText('UNAUTHENTICATED')).toBeInTheDocument()
  })

  it.each(['SUSPENDED', 'DEACTIVATED'] as const)('marks a %s account unavailable', async (status) => {
    const sessionService = new FakeSessionService()
    const globalUserService: GlobalUserServiceContract = {
      resolve: vi.fn(async () => ({ ...globalUser, status })),
      completeProfile: vi.fn(),
    }
    render(<AuthProvider sessionService={sessionService} globalUserService={globalUserService} claimHrEntries={async()=>({claimed:0,needsReview:0})}><Probe /></AuthProvider>)
    await act(async () => sessionService.emit(firebaseUser))
    expect(await screen.findByText('ACCOUNT_UNAVAILABLE')).toBeInTheDocument()
  })
})

it('prompts legacy completed profiles before claiming HR registrations', async () => {
  const sessionService = new FakeSessionService()
  const claimHrEntries = vi.fn(async()=>({claimed:0,needsReview:0}))
  const globalUserService: GlobalUserServiceContract = {resolve:vi.fn(async()=>({...globalUser,fullName:'Existing User',profileCompleted:true})),completeProfile:vi.fn()}
  render(<AuthProvider sessionService={sessionService} globalUserService={globalUserService} claimHrEntries={claimHrEntries}><Probe /></AuthProvider>)
  await act(async()=>sessionService.emit(firebaseUser))
  expect(await screen.findByText('PROFILE_INCOMPLETE')).toBeInTheDocument()
  expect(claimHrEntries).not.toHaveBeenCalled()
})
