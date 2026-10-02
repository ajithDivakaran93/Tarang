import type { InputHTMLAttributes } from 'react'

interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean
}

export function TextInput({ hasError, className = '', ...props }: TextInputProps) {
  return (
    <input
      {...props}
      aria-invalid={hasError || undefined}
      className={`min-h-12 w-full rounded-xl border bg-surface px-4 py-3 text-base text-text-primary shadow-sm outline-none transition-[border-color,box-shadow,background-color] placeholder:text-text-secondary/65 hover:border-primary/45 focus:border-primary focus:ring-4 focus:ring-primary/12 disabled:cursor-not-allowed disabled:bg-background disabled:text-text-secondary ${hasError ? 'border-error focus:border-error focus:ring-error/10' : 'border-border'} ${className}`}
    />
  )
}
