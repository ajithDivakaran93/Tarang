import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { LoadingIndicator } from './LoadingIndicator'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  isLoading?: boolean
  loadingLabel?: string
  children: ReactNode
}

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-text-on-primary shadow-lift hover:bg-primary-hover active:bg-primary-active',
  secondary: 'border border-border bg-surface text-primary hover:border-primary/40 hover:bg-primary/5 active:bg-primary/10',
  ghost: 'bg-transparent text-primary hover:bg-primary/7 active:bg-primary/12',
  danger: 'bg-error text-white hover:brightness-95 active:brightness-90',
}

export function Button({ variant = 'primary', isLoading = false, loadingLabel = 'Loading', disabled, className = '', children, ...props }: ButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled || isLoading}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition-[background-color,border-color,box-shadow,transform] duration-200 hover:-translate-y-px active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0 ${variants[variant]} ${className}`}
    >
      {isLoading && <LoadingIndicator label={loadingLabel} size="sm" inverse={variant === 'primary' || variant === 'danger'} />}
      <span>{isLoading ? loadingLabel : children}</span>
    </button>
  )
}
