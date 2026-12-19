import { useState, type FormEvent } from 'react'
import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { Button } from '@/shared/ui/Button'
import { FormField } from '@/shared/ui/FormField'
import { Panel } from '@/shared/ui/Panel'
import { usePhoneAuthFlow } from '../hooks/usePhoneAuthFlow'
import { AuthExperienceLayout } from '../components/AuthExperienceLayout'

export function AuthenticationPage() {
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const flow = usePhoneAuthFlow()
  const isPhoneStep = flow.stage === 'PHONE'

  return (
    <AuthExperienceLayout
      eyebrow={isPhoneStep ? 'Secure mobile access' : 'Phone verification'}
      title={isPhoneStep ? 'Welcome to Tarang' : 'Check your messages'}
      description={isPhoneStep ? 'Sign in with your mobile number to access your global Tarang identity across festival editions.' : `We sent a six-digit verification code to ${flow.mobileE164}.`}
    >
      <Panel className="p-5 sm:p-7">
        {flow.error && <ToastFeedback tone="error" message={flow.error} />}

        {isPhoneStep ? (
          <form onSubmit={(event: FormEvent) => { event.preventDefault(); void flow.sendOtp(phone) }} className="space-y-6">
            <FormField htmlFor="mobile" label="Mobile number" error={flow.validationError} hint="Use the Indian mobile number you want linked to your Tarang identity.">
              <div className="flex min-h-12 overflow-hidden rounded-xl border border-border bg-surface shadow-sm transition-[border-color,box-shadow] hover:border-primary/45 focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/12">
                <span className="flex items-center border-r border-border bg-background px-4 text-sm font-bold text-primary">+91</span>
                <input
                  id="mobile"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  aria-invalid={Boolean(flow.validationError)}
                  aria-describedby={flow.validationError ? "mobile-error" : "mobile-hint"}
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="98765 43210"
                  maxLength={14}
                  className="min-w-0 flex-1 bg-transparent px-4 py-3 text-base text-text-primary outline-none placeholder:text-text-secondary/65"
                  required
                />
              </div>
            </FormField>

            <Button type="submit" isLoading={flow.isLoading} loadingLabel="Sending code" className="w-full">
              Send verification code
            </Button>

            <div className="flex items-start gap-3 border-t border-border pt-5 text-xs leading-5 text-text-secondary">
              <span aria-hidden="true" className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/8 text-primary">✓</span>
              <p>Firebase Phone Authentication verifies ownership. Tarang never treats a typed number as verified until OTP confirmation succeeds.</p>
            </div>
          </form>
        ) : (
          <form onSubmit={(event: FormEvent) => { event.preventDefault(); void flow.verifyOtp(otp) }} className="space-y-6">
            <FormField htmlFor="otp" label="Six-digit verification code" error={flow.validationError} hint="Enter the code exactly as shown in the SMS or local Auth emulator.">
              <input
                id="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                aria-invalid={Boolean(flow.validationError)}
                aria-describedby={flow.validationError ? "otp-error" : "otp-hint"}
                value={otp}
                onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                maxLength={6}
                className="min-h-16 w-full rounded-xl border border-border bg-surface px-4 py-3 text-center text-2xl font-bold tracking-[0.48em] text-text-primary shadow-sm outline-none transition-[border-color,box-shadow] hover:border-primary/45 focus:border-primary focus:ring-4 focus:ring-primary/12 sm:text-3xl"
                required
              />
            </FormField>

            <Button type="submit" isLoading={flow.isLoading} loadingLabel="Verifying" className="w-full">
              Verify and continue
            </Button>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5 text-sm">
              <Button type="button" variant="ghost" onClick={flow.changePhone} className="min-h-11 px-3">← Change number</Button>
              <Button type="button" variant="secondary" onClick={() => void flow.resendOtp()} disabled={flow.cooldown > 0 || flow.isLoading} className="min-h-11 px-4">
                {flow.cooldown > 0 ? `Resend in ${flow.cooldown}s` : 'Resend code'}
              </Button>
            </div>
          </form>
        )}
      </Panel>

      <div id="phone-recaptcha" aria-hidden="true" />
      <p className="mt-5 text-center text-xs leading-5 text-text-secondary">Protected by Firebase reCAPTCHA and abuse controls.</p>
    </AuthExperienceLayout>
  )
}
