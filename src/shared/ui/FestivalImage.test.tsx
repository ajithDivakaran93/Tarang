import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FestivalImage } from './FestivalImage'

describe('FestivalImage', () => {
  it('uses accessible fallback content when an image cannot load', () => {
    render(<FestivalImage src="/missing-image.webp" alt="Festival performance" fallbackLabel="Photo unavailable" />)
    fireEvent.error(screen.getByRole('img', { name: 'Festival performance' }))
    expect(screen.getByRole('img', { name: 'Festival performance' })).toHaveTextContent('Photo unavailable')
  })

  it('keeps decorative fallback content hidden from assistive technology', () => {
    const { container } = render(<FestivalImage src={null} alt="" />)
    expect(container.querySelector('[aria-hidden="true"]')).toBeInTheDocument()
  })

  it('preserves caller-controlled frame positioning for full-bleed media', () => {
    const { container } = render(<FestivalImage src="/festival.webp" alt="Festival" frameClassName="absolute inset-0" />)
    expect(container.firstElementChild).toHaveClass('absolute', 'inset-0')
    expect(container.firstElementChild).not.toHaveClass('relative')
  })
})
