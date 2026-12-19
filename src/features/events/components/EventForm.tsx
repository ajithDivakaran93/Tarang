import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useState, type FormEvent } from 'react'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { FormField } from '@/shared/ui/FormField'
import { Panel } from '@/shared/ui/Panel'
import { TextInput } from '@/shared/ui/TextInput'
import type { EventValidationErrors } from '../services/eventValidation'
import type { FestivalEvent, FestivalEventInput } from '../types/event'

function localDate(value: Date | null | undefined) {
  if (!value) return ''
  const offset = value.getTimezoneOffset() * 60_000
  return new Date(value.getTime() - offset).toISOString().slice(0, 16)
}

function numeric(value: string) { return value === '' ? null : Number(value) }

const textareaClass = 'min-h-28 w-full rounded-xl border border-border bg-surface px-4 py-3 text-base text-text-primary shadow-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/12'

export function EventForm({ event, isSaving, errors, submitError, onSubmit }: { event?: FestivalEvent; isSaving: boolean; errors: EventValidationErrors; submitError?: string; onSubmit(input: FestivalEventInput): Promise<void> }) {
  const [value, setValue] = useState(() => ({
    name: event?.name ?? '', code: event?.code ?? '', category: event?.category ?? '', type: event?.type ?? 'INDIVIDUAL', mode: event?.mode ?? 'LIVE',
    description: event?.description ?? '', rules: event?.rules ?? '', eligibility: event?.eligibility ?? '', genderEligibility: event?.genderEligibility ?? 'OPEN', modelRequired: event?.modelRequired ? 'YES' : 'NO',
    minParticipants: String(event?.minParticipants ?? 1), maxParticipants: event ? String(event.maxParticipants ?? '') : '1', maxEntriesPerParticipant: String(event?.maxEntriesPerParticipant ?? 1),
    maxEntriesPerCompany: event?.maxEntriesPerCompany ? String(event.maxEntriesPerCompany) : '', capacity: event?.capacity ? String(event.capacity) : '', feeRupees: event ? String(event.feeAmountPaise / 100) : '0',
    registrationOpenAt: localDate(event?.registrationOpenAt), registrationCloseAt: localDate(event?.registrationCloseAt), startsAt: localDate(event?.startsAt), endsAt: localDate(event?.endsAt),
    venue: event?.venue ?? '', judgingCriteria: event?.judgingCriteria.join('\n') ?? '', prizes: event?.prizes.map((prize) => `${prize.position} | ${prize.label} | ${prize.points}`).join('\n') ?? '',
  }))
  const locked = event?.status === 'PUBLISHED'
  const set = (key: keyof typeof value, next: string) => setValue((current) => ({ ...current, [key]: next }))

  async function submit(submitEvent: FormEvent) {
    submitEvent.preventDefault()
    const prizes = value.prizes.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
      const [position = '', label = '', points = ''] = line.split('|').map((part) => part.trim())
      return { position: Number(position), label, points: Number(points) }
    })
    await onSubmit({
      name: value.name, code: value.code, category: value.category, type: value.type as FestivalEventInput['type'], mode: value.mode as FestivalEventInput['mode'],
      description: value.description, rules: value.rules, eligibility: value.eligibility, genderEligibility: value.genderEligibility as FestivalEventInput['genderEligibility'], modelRequired: value.modelRequired === 'YES',
      minParticipants: Number(value.minParticipants), maxParticipants: numeric(value.maxParticipants), maxEntriesPerParticipant: Number(value.maxEntriesPerParticipant),
      maxEntriesPerCompany: numeric(value.maxEntriesPerCompany), capacity: numeric(value.capacity), feeAmountPaise: Math.round(Number(value.feeRupees) * 100),
      registrationOpenAt: value.registrationOpenAt ? new Date(value.registrationOpenAt) : null, registrationCloseAt: value.registrationCloseAt ? new Date(value.registrationCloseAt) : null,
      startsAt: value.startsAt ? new Date(value.startsAt) : null, endsAt: value.endsAt ? new Date(value.endsAt) : null, venue: value.venue,
      judgingCriteria: value.judgingCriteria.split('\n').map((item) => item.trim()).filter(Boolean), prizes,
    })
  }

  return (
    <form onSubmit={(formEvent) => void submit(formEvent)} noValidate className="space-y-6">
      {submitError && <ToastFeedback tone="error" message={submitError} />}
      {locked && <Alert tone="info">Registration settings are locked. Description, schedule, venue, judging criteria and prizes may be edited before the edition goes live.</Alert>}
      <Panel className="p-5 sm:p-7">
        <h2 className="text-xl font-bold text-text-primary">Core configuration</h2>
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <FormField htmlFor="event-name" label="Event name" error={errors.name}><TextInput id="event-name" disabled={locked} value={value.name} maxLength={120} onChange={(e) => set('name', e.target.value)} /></FormField>
          <FormField htmlFor="event-code" label="Stable code" error={errors.code}><TextInput id="event-code" disabled={Boolean(event)} value={value.code} maxLength={50} onChange={(e) => set('code', e.target.value)} placeholder="classical-group-dance" /></FormField>
          <FormField htmlFor="event-category" label="Category" error={errors.category}><TextInput id="event-category" disabled={locked} value={value.category} maxLength={80} onChange={(e) => set('category', e.target.value)} /></FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField htmlFor="event-type" label="Entry type"><select id="event-type" disabled={locked} value={value.type} onChange={(e) => set('type', e.target.value)} className="min-h-12 w-full rounded-xl border border-border bg-surface px-4"><option value="INDIVIDUAL">Individual</option><option value="GROUP">Group</option></select></FormField>
            <FormField htmlFor="event-mode" label="Format"><select id="event-mode" disabled={locked} value={value.mode} onChange={(e) => set('mode', e.target.value)} className="min-h-12 w-full rounded-xl border border-border bg-surface px-4"><option value="LIVE">Live</option><option value="SUBMISSION">Submission</option><option value="HYBRID">Hybrid</option></select></FormField>
          </div>
          <div className="md:col-span-2"><FormField htmlFor="event-description" label="Description" error={errors.description}><textarea id="event-description" disabled={isSaving} value={value.description} maxLength={2000} onChange={(e) => set('description', e.target.value)} className={textareaClass} /></FormField></div>
          <div><FormField htmlFor="event-rules" label="Rules" error={errors.rules}><textarea id="event-rules" disabled={locked} value={value.rules} maxLength={5000} onChange={(e) => set('rules', e.target.value)} className={textareaClass} /></FormField></div>
          <FormField htmlFor="event-model" label="Supporting model" error={errors.modelRequired}><select id="event-model" disabled={locked} value={value.modelRequired} onChange={(e) => set('modelRequired', e.target.value)} className="min-h-12 w-full rounded-xl border border-border bg-surface px-4"><option value="NO">Not required</option><option value="YES">One supporting model required (individual)</option></select></FormField>
          <FormField htmlFor="event-gender" label="Gender eligibility" error={errors.genderEligibility}><select id="event-gender" disabled={locked} value={value.genderEligibility} onChange={(e) => set('genderEligibility', e.target.value)} className="min-h-12 w-full rounded-xl border border-border bg-surface px-4"><option value="OPEN">Open to all</option><option value="MEN">Men only</option><option value="WOMEN">Women only</option></select></FormField>
          <div><FormField htmlFor="event-eligibility" label="Eligibility" error={errors.eligibility}><textarea id="event-eligibility" disabled={locked} value={value.eligibility} maxLength={1000} onChange={(e) => set('eligibility', e.target.value)} className={textareaClass} /></FormField></div>
        </div>
      </Panel>

      <Panel className="p-5 sm:p-7">
        <h2 className="text-xl font-bold text-text-primary">Limits, fee and schedule</h2>
        <p className="mt-2 text-sm text-text-secondary">Fees are stored as INR paise. All limits are enforced again by trusted registration services in Module B.</p>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {([['minParticipants', 'Minimum participants'], ['maxParticipants', 'Maximum participants (blank = no competition limit)'], ['maxEntriesPerParticipant', 'Entries per participant'], ['maxEntriesPerCompany', 'Entries per company (optional)'], ['capacity', 'Total capacity (optional)']] as const).map(([key, label]) => <FormField key={key} htmlFor={`event-${key}`} label={label} error={errors[key]}><TextInput id={`event-${key}`} disabled={locked} type="number" min="1" value={value[key]} onChange={(e) => set(key, e.target.value)} /></FormField>)}
          <FormField htmlFor="event-fee" label="Registration fee (INR)" error={errors.feeAmountPaise}><TextInput id="event-fee" disabled={locked} type="number" min="0" step="0.01" value={value.feeRupees} onChange={(e) => set('feeRupees', e.target.value)} /></FormField>
          {([['registrationOpenAt', 'Registration opens'], ['registrationCloseAt', 'Registration closes'], ['startsAt', 'Event starts'], ['endsAt', 'Event ends']] as const).map(([key, label]) => <FormField key={key} htmlFor={`event-${key}`} label={label} error={errors[key]}><TextInput id={`event-${key}`} disabled={isSaving || (locked && (key === 'registrationOpenAt' || key === 'registrationCloseAt'))} type="datetime-local" value={value[key]} onChange={(e) => set(key, e.target.value)} /></FormField>)}
          <FormField htmlFor="event-venue" label="Venue" optional error={errors.venue}><TextInput id="event-venue" disabled={isSaving} value={value.venue} maxLength={160} onChange={(e) => set('venue', e.target.value)} /></FormField>
        </div>
      </Panel>

      <Panel className="p-5 sm:p-7">
        <h2 className="text-xl font-bold text-text-primary">Judging and prizes</h2>
        <p className="mt-2 text-sm text-text-secondary">Enter one judging criterion per line. Enter prizes as position | label | points. Tied winners will each receive the configured points; group points apply once per group entry.</p>
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <FormField htmlFor="event-criteria" label="Judging criteria" error={errors.judgingCriteria}><textarea id="event-criteria" disabled={isSaving} value={value.judgingCriteria} onChange={(e) => set('judgingCriteria', e.target.value)} className={textareaClass} placeholder={'Technique\nPresentation'} /></FormField>
          <FormField htmlFor="event-prizes" label="Prize positions" error={errors.prizes}><textarea id="event-prizes" disabled={isSaving} value={value.prizes} onChange={(e) => set('prizes', e.target.value)} className={textareaClass} placeholder={'1 | First | 10\n2 | Second | 7'} /></FormField>
        </div>
      </Panel>
      {<div className="flex justify-end"><Button type="submit" isLoading={isSaving} loadingLabel="Saving event">{locked ? 'Save operational details' : event ? 'Save draft' : 'Create draft'}</Button></div>}
    </form>
  )
}
