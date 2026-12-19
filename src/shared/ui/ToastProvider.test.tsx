import { StrictMode, useState } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Alert } from './Alert'
import { ToastFeedback } from './ToastFeedback'
import { ToastProvider } from './ToastProvider'
import { useToast } from './toastContext'

function Actions() {
  const toast = useToast()
  const [feedback, setFeedback] = useState('')
  return <main>
    <Alert tone="info">Payment remains unavailable.</Alert>
    <button onClick={() => toast('success', 'Saved')}>Save</button>
    <button onClick={() => toast('error', 'Could not save')}>Fail</button>
    <button onClick={() => toast('warning', 'Review changes')}>Warn</button>
    <button onClick={() => toast('info', 'Review complete')}>Review</button>
    <button onClick={() => setFeedback('Action completed')}>Legacy action</button>
    <ToastFeedback tone="success" message={feedback} />
  </main>
}

describe('shared notification overlay', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('renders action feedback outside the page without replacing persistent alerts, and deduplicates', () => {
    render(<StrictMode><ToastProvider><Actions /></ToastProvider></StrictMode>)
    fireEvent.click(screen.getByText('Save'))
    fireEvent.click(screen.getByText('Save'))
    const notifications = screen.getByRole('region', { name: 'Notifications' })
    expect(within(notifications).getAllByText('Saved')).toHaveLength(1)
    expect(within(screen.getByRole('main')).queryByText('Saved')).not.toBeInTheDocument()
    expect(screen.getByText('Payment remains unavailable.')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Legacy action'))
    expect(within(notifications).getAllByText('Action completed')).toHaveLength(1)
  })

  it('uses distinct durations and allows manual dismissal', () => {
    render(<ToastProvider><Actions /></ToastProvider>)
    fireEvent.click(screen.getByText('Save'))
    fireEvent.click(screen.getByText('Fail'))
    fireEvent.click(screen.getByText('Warn'))
    fireEvent.click(screen.getByText('Review'))
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save')
    act(() => { vi.advanceTimersByTime(3000) })
    expect(screen.queryByText('Saved')).not.toBeInTheDocument()
    expect(screen.getByText('Could not save')).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(1000) })
    expect(screen.queryByText('Review complete')).not.toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(1000) })
    expect(screen.queryByText('Review changes')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }))
    expect(screen.queryByText('Could not save')).not.toBeInTheDocument()
  })

  it('pauses dismissal while focused and removes notifications on identity change', () => {
    const { rerender } = render(<ToastProvider key="person-a"><Actions /></ToastProvider>)
    fireEvent.click(screen.getByText('Save'))
    const close = screen.getByRole('button', { name: 'Dismiss notification' })
    fireEvent.focus(close)
    act(() => { vi.advanceTimersByTime(5000) })
    expect(screen.getByText('Saved')).toBeInTheDocument()
    fireEvent.blur(close)
    act(() => { vi.advanceTimersByTime(3000) })
    expect(screen.queryByText('Saved')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('Fail'))
    rerender(<ToastProvider key="person-b"><Actions /></ToastProvider>)
    expect(screen.queryByText('Could not save')).not.toBeInTheDocument()
  })
})
