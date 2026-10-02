import { FirebaseError } from 'firebase/app'

const messages: Record<string, string> = {
  'auth/invalid-phone-number': 'Enter a valid mobile number.',
  'auth/missing-phone-number': 'Enter your mobile number.',
  'auth/too-many-requests': 'Too many attempts. Please wait before trying again.',
  'auth/quota-exceeded': 'SMS verification is temporarily unavailable. Please try again later.',
  'auth/captcha-check-failed': 'The security check failed. Refresh the page and try again.',
  'auth/invalid-app-credential': 'The security check expired. Please request a new code.',
  'auth/invalid-verification-code': 'That verification code is incorrect.',
  'auth/code-expired': 'That verification code has expired. Request a new code.',
  'auth/session-expired': 'This verification session has expired. Request a new code.',
  'auth/missing-verification-code': 'Enter the verification code.',
  'auth/network-request-failed': 'Check your internet connection and try again.',
}

export function getAuthErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) return messages[error.code] ?? 'Authentication failed. Please try again.'
  if (error instanceof Error) return error.message
  return 'Authentication failed. Please try again.'
}
