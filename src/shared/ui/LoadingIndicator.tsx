interface LoadingIndicatorProps {
  label?: string
  size?: 'sm' | 'md'
  inverse?: boolean
}

export function LoadingIndicator({ label = 'Loading', size = 'md', inverse = false }: LoadingIndicatorProps) {
  const dimensions = size === 'sm' ? 'h-4 w-4 border-2' : 'h-6 w-6 border-[3px]'
  const colors = inverse ? 'border-white/35 border-t-white' : 'border-primary/20 border-t-primary'

  return (
    <span role="status" className="inline-flex items-center gap-2">
      <span aria-hidden="true" className={`loading-spin inline-block rounded-full ${dimensions} ${colors}`} />
      <span className="sr-only">{label}</span>
    </span>
  )
}
