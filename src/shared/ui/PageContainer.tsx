import type { HTMLAttributes } from 'react'

type PageContainerProps = HTMLAttributes<HTMLDivElement> & { width?: 'standard' | 'workspace' }

export function PageContainer({ className = '', width = 'standard', ...props }: PageContainerProps) {
  return <div {...props} className={`mx-auto w-full ${width === 'workspace' ? 'max-w-[100rem]' : 'max-w-7xl'} px-4 sm:px-6 lg:px-8 ${className}`} />
}
