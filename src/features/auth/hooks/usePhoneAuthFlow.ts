import { useEffect, useMemo, useState } from 'react'
import { getAuthErrorMessage } from '../services/authErrors'
import { FirebasePhoneAuthService, type PhoneAuthService } from '../services/phoneAuthService'
import { normalizeIndianPhoneNumber, validateOtp } from '../services/phoneNumber'

const RESEND_COOLDOWN_SECONDS = 30

export function usePhoneAuthFlow(serviceOverride?: PhoneAuthService) {
  const service = useMemo(() => serviceOverride ?? new FirebasePhoneAuthService(), [serviceOverride])
  const [stage, setStage] = useState<'PHONE' | 'OTP'>('PHONE')
  const [mobileE164, setMobileE164] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  useEffect(() => () => service.clear(), [service])

  async function sendOtp(phoneInput: string) {
    setError(null)
    setIsLoading(true)
    try {
      const normalized = normalizeIndianPhoneNumber(phoneInput)
      await service.sendOtp(normalized, 'phone-recaptcha')
      setMobileE164(normalized)
      setStage('OTP')
      setCooldown(RESEND_COOLDOWN_SECONDS)
    } catch (sendError) {
      setError(getAuthErrorMessage(sendError))
    } finally {
      setIsLoading(false)
    }
  }

  async function resendOtp() {
    if (cooldown > 0 || !mobileE164) return
    await sendOtp(mobileE164)
  }

  async function verifyOtp(codeInput: string) {
    setError(null)
    setIsLoading(true)
    try {
      await service.verifyOtp(validateOtp(codeInput))
    } catch (verificationError) {
      setError(getAuthErrorMessage(verificationError))
    } finally {
      setIsLoading(false)
    }
  }

  function changePhone() {
    service.clear()
    setStage('PHONE')
    setMobileE164('')
    setCooldown(0)
    setError(null)
  }

  return { stage, mobileE164, cooldown, isLoading, error, sendOtp, resendOtp, verifyOtp, changePhone }
}
