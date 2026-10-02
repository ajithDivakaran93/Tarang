const INDIAN_MOBILE_PATTERN = /^[6-9]\d{9}$/

export function normalizeIndianPhoneNumber(input: string): string {
  const compact = input.replace(/[\s()-]/g, '')
  const nationalNumber = compact.startsWith('+91')
    ? compact.slice(3)
    : compact.startsWith('91') && compact.length === 12
      ? compact.slice(2)
      : compact

  if (!INDIAN_MOBILE_PATTERN.test(nationalNumber)) {
    throw new Error('Enter a valid 10-digit Indian mobile number.')
  }

  return `+91${nationalNumber}`
}

export function validateOtp(code: string): string {
  const normalized = code.trim()
  if (!/^\d{6}$/.test(normalized)) throw new Error('Enter the 6-digit verification code.')
  return normalized
}
