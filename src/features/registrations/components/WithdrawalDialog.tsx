import { useEffect, useId, useRef } from 'react'
import { Button } from '@/shared/ui/Button'

export function WithdrawalDialog({ eventName, busy, onClose, onConfirm }: { eventName: string; busy: boolean; onClose: () => void; onConfirm: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => { element?.close() }
  }, [])
  return <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={descriptionId} onCancel={event => { event.preventDefault(); if (!busy) onClose() }} className="w-[calc(100%_-_2rem)] max-w-md rounded-xl border border-border bg-surface p-5 text-text-primary shadow-panel backdrop:bg-public-deep/60">
    <h2 id={titleId} className="text-xl font-bold text-primary">Withdraw registration?</h2>
    <p id={descriptionId} className="mt-3 break-words text-sm leading-6">Withdraw your entry for <strong>{eventName}</strong>? This releases your reservation and removes its pending fee.</p>
    <div className="mt-5 flex flex-wrap justify-end gap-2">
      <Button type="button" variant="secondary" autoFocus disabled={busy} onClick={onClose}>Keep registration</Button>
      <Button type="button" variant="danger" isLoading={busy} loadingLabel="Withdrawing" onClick={onConfirm}>Confirm withdrawal</Button>
    </div>
  </dialog>
}
