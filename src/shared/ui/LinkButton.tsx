import type { ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'

type LinkButtonVariant = 'primary' | 'secondary' | 'inverse'

interface LinkButtonProps extends LinkProps {
  children: ReactNode
  variant?: LinkButtonVariant
  className?: string
}

const variants: Record<LinkButtonVariant, string> = {
  primary: 'bg-action text-white shadow-lift hover:bg-action-hover',
  secondary: 'border border-border bg-surface text-primary hover:border-primary/30 hover:bg-lavender',
  inverse: 'border border-white/25 bg-white/10 text-white hover:border-white/40 hover:bg-white/20',
}

export function LinkButton({ children, variant = 'primary', className = '', ...props }: LinkButtonProps) {
  return (
    <Link
      {...props}
      className={`inline-flex min-h-12 items-center justify-center rounded-xl px-5 py-3 text-sm font-bold transition-[background-color,border-color,transform] duration-200 hover:-translate-y-px active:translate-y-0 ${variants[variant]} ${className}`}
    >
      {children}
    </Link>
  )
}
