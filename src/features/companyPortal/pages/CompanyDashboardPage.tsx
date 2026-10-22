import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { eventService } from '@/features/events/services/eventServiceInstance'
import type { FestivalEvent } from '@/features/events/types/event'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Panel } from '@/shared/ui/Panel'
import { StatusBadge } from '@/shared/ui/StatusBadge'
import { companyPortalService } from '../services/companyPortalServiceInstance'
import type { CompanyBatchItemInput, CompanyBatchPreview, CompanyPortalSnapshot } from '../types/companyPortal'

const formatCurrency = (amountPaise: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
}).format(amountPaise / 100)

export function CompanyDashboardPage() {
  const { editionId = '' } = useParams()
  const [snapshot, setSnapshot] = useState<CompanyPortalSnapshot | null>(null)
  const [events, setEvents] = useState<FestivalEvent[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState('')
  const [inviteLink, setInviteLink] = useState('')
  const [selectedEvent, setSelectedEvent] = useState('')
  const [selectedAssociates, setSelectedAssociates] = useState<string[]>([])
  const [draftItems, setDraftItems] = useState<CompanyBatchItemInput[]>([])
  const [preview, setPreview] = useState<CompanyBatchPreview | null>(null)
  const [requestKey, setRequestKey] = useState(() => `company-batch-${crypto.randomUUID()}`)
  const [editingBatchId, setEditingBatchId] = useState('')

  const refresh = useCallback(async () => {
    try {
      const [portal, published] = await Promise.all([
        companyPortalService.snapshot(editionId),
        eventService.listPublished(editionId),
      ])
      setSnapshot(portal)
      setEvents(published)
      setError('')
    } catch {
      setError('Company workspace could not be loaded or access is not approved.')
    }
  }, [editionId])

  useEffect(() => { void refresh() }, [refresh])

  const account = snapshot?.accounts.find((item) => item.status === 'APPROVED') ?? snapshot?.accounts[0]
  const verified = useMemo(
    () => snapshot?.associates.filter((item) => item.status === 'VERIFIED') ?? [],
    [snapshot],
  )

  async function invite(type: 'ASSOCIATE' | 'REPRESENTATIVE') {
    if (!account) return
    setBusy(`invite-${type}`)
    try {
      const result = await companyPortalService.createInvitation(
        editionId,
        account.companyId,
        type,
        type === 'REPRESENTATIVE' ? 'HR' : null,
      )
      setInviteLink(`${window.location.origin}/company/invitations/${result.token}`)
      await refresh()
    } catch {
      setError('Invitation could not be created.')
    } finally {
      setBusy('')
    }
  }

  async function revokeInvitation(invitationId: string) {
    if (!account) return
    setBusy(`revoke-invite-${invitationId}`)
    try {
      await companyPortalService.revokeInvitation(editionId, account.companyId, invitationId)
      setInviteLink('')
      await refresh()
    } catch {
      setError('Invitation could not be revoked.')
    } finally {
      setBusy('')
    }
  }

  async function verify(userId: string, decision: 'VERIFY' | 'REVOKE') {
    if (!account) return
    setBusy(`associate-${userId}`)
    try {
      await companyPortalService.verifyAssociate(editionId, account.companyId, userId, decision)
      await refresh()
    } catch {
      setError('Associate status could not be updated.')
    } finally {
      setBusy('')
    }
  }

  function batchInput() {
    return { editionId, companyId: account!.companyId, items: draftItems, idempotencyKey: requestKey }
  }

  function addEntry() {
    if (!selectedEvent || selectedAssociates.length === 0) {
      setError('Select an event and at least one verified associate.')
      return
    }
    const currentEvent = events.find((item) => item.id === selectedEvent)
    if (!currentEvent) return
    if ((currentEvent.type === 'INDIVIDUAL' && selectedAssociates.length !== 1)
      || selectedAssociates.length < currentEvent.minParticipants
      || selectedAssociates.length > currentEvent.maxParticipants) {
      setError(`This event requires ${currentEvent.minParticipants}–${currentEvent.maxParticipants} participants.`)
      return
    }
    setDraftItems((items) => [...items, {
      eventId: selectedEvent,
      participantUserIds: selectedAssociates,
    }])
    setSelectedEvent('')
    setSelectedAssociates([])
    setPreview(null)
    setError('')
  }

  async function validateBatch() {
    if (!account || draftItems.length === 0) {
      setError('Add at least one event entry.')
      return
    }
    setBusy('preview')
    try {
      setPreview(await companyPortalService.previewBatch(batchInput()))
      setError('')
    } catch {
      setError('Batch could not be validated.')
    } finally {
      setBusy('')
    }
  }

  async function saveBatch() {
    if (!account || !preview || preview.items.some((item) => !item.valid)) return
    setBusy('save')
    try {
      if (editingBatchId) {
        await companyPortalService.updateBatch({
          editionId,
          companyId: account.companyId,
          batchId: editingBatchId,
          items: draftItems,
        })
      } else {
        await companyPortalService.createBatch(batchInput())
      }
      setPreview(null)
      setDraftItems([])
      setEditingBatchId('')
      setRequestKey(`company-batch-${crypto.randomUUID()}`)
      setNotice(editingBatchId ? 'Reviewed draft updated.' : 'Reviewed draft saved. Submit it only after checking every entry.')
      await refresh()
    } catch {
      setError('Batch draft could not be saved. Revalidate before retrying.')
    } finally {
      setBusy('')
    }
  }

  function editBatch(batch: CompanyPortalSnapshot['batches'][number]) {
    setDraftItems(batch.items.map(({ eventId, participantUserIds }) => ({ eventId, participantUserIds })))
    setEditingBatchId(batch.id)
    setPreview(null)
    setNotice('Draft loaded into the builder. Validate it again before saving.')
  }

  async function submitBatch(batchId: string) {
    if (!account) return
    setBusy(`submit-${batchId}`)
    try {
      await companyPortalService.submitBatch(editionId, account.companyId, batchId)
      setNotice('Consent requests are now visible to every affected participant.')
      await refresh()
    } catch {
      setError('Batch submission failed because eligibility, limits, pricing, or capacity-related state changed.')
    } finally {
      setBusy('')
    }
  }

  async function prepareCheckout(batchId: string) {
    if (!account) return
    setBusy(`checkout-${batchId}`)
    try {
      const result = await companyPortalService.prepareCheckout(editionId, account.companyId, batchId)
      setNotice(`Checkout-ready total: ${formatCurrency(result.totalAmountPaise)}. A payment gateway is not enabled, so no order or charge was created.`)
    } catch {
      setError('This batch is not ready for checkout or its hold expired.')
    } finally {
      setBusy('')
    }
  }

  if (error && !snapshot) return <div className="space-y-5"><Alert tone="error">{error}</Alert><Link className="font-bold text-primary" to={`/company/editions/${editionId}/onboarding`}>Request Company Account access →</Link></div>
  if (!snapshot) return <p role="status">Loading Company Portal…</p>
  if (!account || account.status !== 'APPROVED') return <div className="space-y-5"><Alert tone="info">{account ? `Company Account status: ${account.status}.` : 'No Company Account request exists for your user.'} Admin approval is required.</Alert><Link className="font-bold text-primary" to={`/company/editions/${editionId}/onboarding`}>Open onboarding →</Link></div>

  return (
    <div className="space-y-8">
      <header><p className="text-xs font-bold uppercase tracking-[0.2em] text-action">{account.role?.replace('_', ' ')}</p><h1 className="mt-2 text-4xl font-bold text-primary">{account.companyName}</h1><p className="mt-3 text-text-secondary">Verified edition-scoped Company Portal workspace.</p></header>
      {error && <Alert tone="error">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel className="p-6">
          <h2 className="text-xl font-bold text-primary">Representatives & associates</h2>
          <p className="mt-2 text-sm text-text-secondary">Links are private, single-use and expire after seven days. Recipients must authenticate and match the company.</p>
          <div className="mt-5 flex flex-wrap gap-3"><Button onClick={() => void invite('ASSOCIATE')} isLoading={busy === 'invite-ASSOCIATE'} disabled={Boolean(busy)}>Invite associate</Button>{account.role === 'COMPANY_ADMIN' && <Button variant="secondary" disabled={Boolean(busy)} onClick={() => void invite('REPRESENTATIVE')}>Invite HR representative</Button>}</div>
          {inviteLink && <div className="mt-4"><label className="text-sm font-semibold" htmlFor="invite-link">Copy this link securely</label><input id="invite-link" readOnly value={inviteLink} className="mt-2 min-h-12 w-full rounded-xl border border-border bg-background px-4" /></div>}
          <div className="mt-4 space-y-2">{snapshot.invitations.filter((item) => item.status === 'ACTIVE').map((invitation) => <div key={invitation.id} className="flex items-center justify-between gap-3 rounded-xl bg-background p-3 text-sm"><span>{invitation.type.replace('_', ' ')} · expires {new Date(invitation.expiresAt).toLocaleDateString('en-IN')}</span><Button variant="ghost" disabled={Boolean(busy)} onClick={() => void revokeInvitation(invitation.id)}>Revoke</Button></div>)}</div>
          <div className="mt-6 space-y-3">{snapshot.associates.map((associate) => <div key={associate.userId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4"><div><p className="font-bold">{associate.fullName}</p><p className="text-sm text-text-secondary">{associate.tarangId}</p></div><div className="flex items-center gap-2"><StatusBadge>{associate.status.replaceAll('_', ' ')}</StatusBadge>{associate.status === 'PENDING_VERIFICATION' && <Button variant="secondary" disabled={Boolean(busy)} onClick={() => void verify(associate.userId, 'VERIFY')}>Verify</Button>}{associate.status === 'VERIFIED' && <Button variant="ghost" disabled={Boolean(busy)} onClick={() => void verify(associate.userId, 'REVOKE')}>Revoke</Button>}</div></div>)}</div>
        </Panel>
        <Panel className="p-6">
          <h2 className="text-xl font-bold text-primary">Bulk registration builder</h2>
          <p className="mt-2 text-sm text-text-secondary">One fee is charged per entry. Group fees are never multiplied by participant count.</p>
          {editingBatchId && <div className="mt-4"><Alert tone="info">Editing an existing draft. Submitted batches cannot be edited.</Alert></div>}
          <label className="mt-5 block text-sm font-semibold" htmlFor="batch-event">Published event</label>
          <select id="batch-event" value={selectedEvent} onChange={(event) => { setSelectedEvent(event.target.value); setSelectedAssociates([]); setPreview(null) }} className="mt-2 min-h-12 w-full rounded-xl border border-border bg-surface px-4"><option value="">Choose event</option>{events.map((event) => <option key={event.id} value={event.id}>{event.name} · {event.type}</option>)}</select>
          <fieldset className="mt-5"><legend className="text-sm font-semibold">Verified associates</legend><div className="mt-2 max-h-56 space-y-2 overflow-auto">{verified.map((associate) => <label key={associate.userId} className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-3"><input type="checkbox" checked={selectedAssociates.includes(associate.userId)} onChange={(event) => setSelectedAssociates((current) => event.target.checked ? [...current, associate.userId] : current.filter((item) => item !== associate.userId))} /><span>{associate.fullName} · {associate.tarangId}</span></label>)}</div></fieldset>
          <Button className="mt-4" variant="secondary" disabled={Boolean(busy)} onClick={addEntry}>Add entry</Button>
          {draftItems.length > 0 && <div className="mt-5 space-y-2">{draftItems.map((item, index) => <div key={`${item.eventId}-${index}`} className="flex items-center justify-between rounded-xl bg-background p-3 text-sm"><span>{events.find((event) => event.id === item.eventId)?.name ?? item.eventId} · {item.participantUserIds.length} participant{item.participantUserIds.length === 1 ? '' : 's'}</span><Button variant="ghost" disabled={Boolean(busy)} onClick={() => { setDraftItems((items) => items.filter((_, itemIndex) => itemIndex !== index)); setPreview(null) }}>Remove</Button></div>)}</div>}
          <Button className="mt-5" variant="secondary" isLoading={busy === 'preview'} disabled={Boolean(busy)} onClick={() => void validateBatch()}>Validate batch</Button>
          {preview && <div className="mt-5 rounded-xl bg-background p-4"><p className="font-bold">Trusted total: {formatCurrency(preview.totalAmountPaise)}</p>{preview.items.map((item) => <p key={item.index} className={`mt-2 text-sm ${item.valid ? 'text-success' : 'text-error'}`}>{item.valid ? 'Entry is valid.' : item.message}</p>)}<Button className="mt-4" disabled={preview.items.some((item) => !item.valid) || Boolean(busy)} isLoading={busy === 'save'} onClick={() => void saveBatch()}>{editingBatchId ? 'Update reviewed draft' : 'Save reviewed draft'}</Button></div>}
        </Panel>
      </div>
      <Panel className="p-6">
        <h2 className="text-xl font-bold text-primary">Registration & payment history</h2>
        {snapshot.batches.length === 0 ? <p className="mt-3 text-text-secondary">No company batches yet.</p> : <div className="mt-4 space-y-3">{snapshot.batches.map((batch) => <div key={batch.id} className="rounded-xl border border-border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-mono text-xs">{batch.id.slice(0, 16)}…</p><p className="mt-2 font-semibold">{batch.itemCount} entr{batch.itemCount === 1 ? 'y' : 'ies'} · {formatCurrency(batch.totalAmountPaise)}</p><p className="mt-1 text-sm text-text-secondary">Consent: {batch.consentAcceptedCount}/{batch.consentRequiredCount}{batch.failureReason ? ` · ${batch.failureReason.replaceAll('_', ' ')}` : ''}</p></div><StatusBadge>{batch.status.replaceAll('_', ' ')}</StatusBadge></div><div className="mt-3 flex flex-wrap gap-2">{batch.status === 'DRAFT' && <><Button variant="secondary" disabled={Boolean(busy)} onClick={() => editBatch(batch)}>Edit draft</Button><Button isLoading={busy === `submit-${batch.id}`} disabled={Boolean(busy)} onClick={() => void submitBatch(batch.id)}>Submit for consent</Button></>}{batch.status === 'READY_FOR_PAYMENT' && <Button isLoading={busy === `checkout-${batch.id}`} disabled={Boolean(busy)} onClick={() => void prepareCheckout(batch.id)}>Prepare checkout</Button>}</div></div>)}</div>}
        <div className="mt-5"><Alert tone="info">Payment settlement remains disabled until a gateway is approved. Checkout preparation never marks a batch paid.</Alert></div>
      </Panel>
    </div>
  )
}
