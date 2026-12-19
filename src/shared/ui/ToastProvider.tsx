import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ToastContext, type Notify, type ToastTone } from './toastContext'

const durations: Record<ToastTone, number> = { success: 3000, error: 6000, warning: 5000, info: 4000 }
const appearance: Record<ToastTone, { label: string; classes: string; symbol: string }> = {
  success: { label: 'Success', classes: 'border-l-success text-success', symbol: '✓' },
  error: { label: 'Error', classes: 'border-l-error text-error', symbol: '!' },
  warning: { label: 'Warning', classes: 'border-l-warning text-warning', symbol: '!' },
  info: { label: 'Information', classes: 'border-l-info text-info', symbol: 'i' },
}
type Toast = { id: number; tone: ToastTone; message: string }

function ToastItem({ item, dismiss }: { item: Toast; dismiss: (id: number) => void }) {
  const remaining = useRef(durations[item.tone])
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    if (hovered || focused) return
    const started = Date.now()
    const timer = window.setTimeout(() => dismiss(item.id), remaining.current)
    return () => {
      window.clearTimeout(timer)
      remaining.current = Math.max(0, remaining.current - (Date.now() - started))
    }
  }, [dismiss, focused, hovered, item.id])
  const style = appearance[item.tone]
  return <div className={`tarang-toast pointer-events-auto flex min-w-0 items-start gap-3 rounded-xl border border-l-4 border-border bg-surface-elevated px-3 py-2.5 shadow-lift ${style.classes}`}
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false) }}>
    <span aria-hidden="true" className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current text-sm font-bold">{style.symbol}</span>
    <div role={item.tone === 'error' ? 'alert' : 'status'} aria-atomic="true" className="min-w-0 flex-1 py-1.5">
      <p className="text-xs font-bold">{style.label}</p>
      <p className="mt-0.5 break-words text-sm leading-5 text-text-primary">{item.message}</p>
    </div>
    <button type="button" aria-label="Dismiss notification" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-xl text-text-secondary hover:bg-background" onClick={() => dismiss(item.id)}>×</button>
  </div>
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const sequence = useRef(0)
  const dismiss = useCallback((id: number) => setItems(old => old.filter(item => item.id !== id)), [])
  const notify: Notify = useCallback((tone, value) => {
    const message = value.trim()
    if (!message) return
    const toast = { id: ++sequence.current, tone, message }
    setItems(old => old.some(item => item.tone === tone && item.message === message) ? old : [...old.slice(-3), toast])
  }, [])
  return <ToastContext.Provider value={notify}>
    {children}
    {items.length > 0 && createPortal(
      <section aria-label="Notifications" className="tarang-toast-viewport pointer-events-none fixed z-[100] flex flex-col gap-2 overflow-y-auto">
        {items.map(item => <ToastItem key={item.id} item={item} dismiss={dismiss} />)}
      </section>,
      document.body,
    )}
  </ToastContext.Provider>
}
