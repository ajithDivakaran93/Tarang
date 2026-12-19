import { createContext, useContext } from 'react'

export type ToastTone = 'success' | 'error' | 'warning' | 'info'
export type Notify = (tone: ToastTone, message: string) => void

export const ToastContext = createContext<Notify | null>(null)

// An isolated feature may be rendered independently of the application shell.
const noop: Notify = () => undefined
export function useToast(): Notify {
  return useContext(ToastContext) ?? noop
}
