import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { guideCategoryKey, guidesForCategory } from '../lib/guides'
import type { GuideSummary } from '../lib/types'
import { RelatedGuides } from './RelatedGuides'

const guide = (slug: string, category: string): GuideSummary =>
  ({ slug, title: `Guía ${slug}`, subtitle: null, category, author: 'el Pato', readingMinutes: 5, publishedAt: '2026-12-01T06:00:00Z', updatedAt: '2026-12-01T06:00:00Z', items: 5, pricesCheckedAt: null }) as GuideSummary

describe('guides of a category page', () => {
  it('matches the guide label to the tag without accents, newest first, up to three', () => {
    expect(guideCategoryKey('Tecnología')).toBe('tecnologia')
    const list = [guide('a', 'Tecnología'), guide('b', 'Hogar'), guide('c', 'tecnologia'), guide('d', 'Tecnología'), guide('e', 'Tecnología')]
    expect(guidesForCategory(list, 'tecnologia').map((g) => g.slug)).toEqual(['a', 'c', 'd'])
    expect(guidesForCategory(list, 'gaming')).toEqual([])
  })
})

describe('RelatedGuides', () => {
  it('renders nothing without guides', () => {
    const { container } = render(<RelatedGuides guides={[]} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('links each guide with an h3 under its own h2', () => {
    render(<RelatedGuides guides={[guide('mantas', 'Hogar')]} />)
    expect(screen.getByRole('heading', { level: 2, name: 'Guías de compra relacionadas' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Guía mantas' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Guía mantas' })).toHaveAttribute('href', '/guias/mantas')
  })
})
