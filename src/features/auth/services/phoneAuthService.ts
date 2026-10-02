import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type Auth,
  type ConfirmationResult,
  type UserCredential,
} from 'firebase/auth'
import { auth } from '@/lib/firebase'

export interface PhoneAuthService {
  sendOtp(mobileE164: string, recaptchaContainerId: string): Promise<void>
  verifyOtp(code: string): Promise<UserCredential>
  clear(): void
}

export class FirebasePhoneAuthService implements PhoneAuthService {
  private verifier: RecaptchaVerifier | null = null
  private confirmation: ConfirmationResult | null = null

  constructor(private readonly firebaseAuth: Auth = auth) {}

  async sendOtp(mobileE164: string, recaptchaContainerId: string): Promise<void> {
    this.clearVerifier()
    this.verifier = new RecaptchaVerifier(this.firebaseAuth, recaptchaContainerId, { size: 'invisible' })

    try {
      this.confirmation = await signInWithPhoneNumber(this.firebaseAuth, mobileE164, this.verifier)
    } catch (error) {
      this.clearVerifier()
      throw error
    }
  }

  async verifyOtp(code: string): Promise<UserCredential> {
    if (!this.confirmation) throw new Error('Request a new verification code before continuing.')
    return this.confirmation.confirm(code)
  }

  clear(): void {
    this.confirmation = null
    this.clearVerifier()
  }

  private clearVerifier(): void {
    this.verifier?.clear()
    this.verifier = null
  }
}
