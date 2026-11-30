import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { GuideSummary } from '../lib/types'
import { GuideLinks } from './RelatedGuides'

const guide = { slug: 'freidoras-de-aire-menos-100', title: 'Freidoras de aire por menos de 100 €', category: 'Hogar' } as GuideSummary

describe('GuideLinks', () => {
  it('links each guide of the category', () => {
    render(<GuideLinks guides={[guide]} />)
    const nav = screen.getByRole('navigation', { name: 'Guías de compra de esta categoría' })
    expect(nav).toBeInTheDocument()
    expect(screen.getByRole('link', { name: guide.title })).toHaveAttribute('href', '/guias/freidoras-de-aire-menos-100')
  })

  it('renders nothing without guides', () => {
    const { container } = render(<GuideLinks guides={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
