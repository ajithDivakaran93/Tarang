import { isGender, type Gender } from '../types/gender'
import { useToast } from '@/shared/ui/toastContext'
import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/shared/ui/Button'
import { FormField } from '@/shared/ui/FormField'
import { Panel } from '@/shared/ui/Panel'
import { StatusBadge } from '@/shared/ui/StatusBadge'
import { TextInput } from '@/shared/ui/TextInput'
import { useAuth } from '../hooks/useAuth'
import { AuthExperienceLayout } from '../components/AuthExperienceLayout'

export function ProfileCompletionPage() {
  const notify = useToast()
  const { session, completeProfile } = useAuth()
  const navigate = useNavigate()
  const [fullName, setFullName] = useState(session.status === 'PROFILE_INCOMPLETE' ? session.globalUser.fullName ?? '' : '')
  const [email, setEmail] = useState(session.status === 'PROFILE_INCOMPLETE' ? session.globalUser.email ?? '' : '')
  const [gender, setGender] = useState<Gender | ''>(session.status === 'PROFILE_INCOMPLETE' ? session.globalUser.gender ?? '' : '')
  const [genderError,setGenderError]=useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (session.status !== 'PROFILE_INCOMPLETE') return null

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null); setGenderError(null)
    if(!isGender(gender)){setGenderError('Select your gender.');return}
    setIsSaving(true)
    try {
      await completeProfile(fullName, email, gender)
      notify('success', 'Your profile has been saved.')
      navigate('/participant', { replace: true })
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save your profile.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <AuthExperienceLayout eyebrow="Global profile · Step 2 of 2" title="Make your Tarang identity yours" description="Add the details used for your global profile. Edition, company and event information come later.">
      <Panel className="p-5 sm:p-7">
        {error && <ToastFeedback tone="error" message={error} />}
        <form onSubmit={submit} className="space-y-5">
          <FormField htmlFor="verified-mobile" label="Mobile number" hint="Verified by Firebase Phone Authentication and read-only in this workflow.">
            <div className="relative">
              <TextInput id="verified-mobile" value={session.globalUser.mobileE164} readOnly className="pr-28 font-medium" />
              <span className="absolute right-3 top-1/2 -translate-y-1/2"><StatusBadge tone="success">● Verified</StatusBadge></span>
            </div>
          </FormField>

          <FormField htmlFor="full-name" label="Full name">
            <TextInput id="full-name" value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={100} autoComplete="name" placeholder="Enter your full name" required />
          </FormField>

          <FormField htmlFor="email" label="Email address" hint="Required for festival confirmations. Mobile OTP remains your login method.">
            <TextInput id="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} autoComplete="email" placeholder="name@example.com" required />
          </FormField>

          <FormField htmlFor="gender" label="Gender" error={genderError} hint="Used to determine eligibility for gender-specific events. You can choose not to disclose; open events remain available.">
            <select id="gender" value={gender} required disabled={Boolean(session.globalUser.gender)} onChange={event=>{setGender(event.target.value as Gender | '');setGenderError(null)}} aria-invalid={Boolean(genderError)} aria-describedby={genderError ? 'gender-error' : 'gender-hint'} className="min-h-12 w-full rounded-xl border border-border bg-surface px-4 text-text-primary">
              <option value="">Select gender</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option><option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
            </select>
          </FormField>

          <Button type="submit" isLoading={isSaving} loadingLabel="Saving profile" className="mt-2 w-full">
            Continue to participant workspace
          </Button>
        </form>
      </Panel>
    </AuthExperienceLayout>
  )
}
