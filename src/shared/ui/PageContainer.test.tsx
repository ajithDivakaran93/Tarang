import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PageContainer } from './PageContainer'

describe('PageContainer', () => {
  it('preserves the standard reading width and responsive gutters', () => {
    render(<PageContainer data-testid="container">Public page</PageContainer>)
    expect(screen.getByTestId('container')).toHaveClass('max-w-7xl', 'px-4', 'sm:px-6', 'lg:px-8')
  })
  it('gives workspaces extra desktop width without changing mobile gutters or leaking a DOM width attribute', () => {
    render(<PageContainer width="workspace" className="py-4" data-testid="container">Workspace</PageContainer>)
    const container = screen.getByTestId('container')
    expect(container).toHaveClass('max-w-[100rem]', 'w-full', 'px-4', 'sm:px-6', 'lg:px-8', 'py-4')
    expect(container).not.toHaveClass('max-w-7xl')
    expect(container).not.toHaveAttribute('width')
  })
})
