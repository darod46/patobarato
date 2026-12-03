import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { GuideSummary } from '../lib/types'
import { HomeGuides } from './HomeGuides'

const NOW = new Date('2026-12-03T10:00:00Z')
const guide = (slug: string, title: string): GuideSummary => ({
  slug,
  title,
  subtitle: null,
  category: 'Hogar',
  author: 'el Pato',
  readingMinutes: 5,
  publishedAt: '2026-12-03T09:00:00Z',
  updatedAt: '2026-12-03T09:00:00Z',
  items: 5,
  pricesCheckedAt: null,
  kind: 'compra',
})
const five = ['calientamanos-recargables', 'b', 'c', 'd', 'e'].map((s, i) => guide(s, `Guía ${i + 1}`))

describe('HomeGuides', () => {
  it('has the page h1 and names the stores', () => {
    render(<HomeGuides guides={[]} storeNames={['Amazon', 'AliExpress']} now={NOW} />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Guías de compra, chollos y cupones')
    expect(screen.getByText('Productos comparados y ofertas de Amazon y AliExpress. Sin registros ni spam.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Leer la guía/ })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Más guías recientes' })).toBeNull()
  })

  it('falls back to Amazon without stores', () => {
    render(<HomeGuides guides={[]} storeNames={[]} now={NOW} />)
    expect(screen.getByText(/ofertas de Amazon\./)).toBeInTheDocument()
  })

  it('shows the newest guide as the banner with a priority cover and the next three as cards', () => {
    render(<HomeGuides guides={five} storeNames={['Amazon']} now={NOW} />)
    expect(screen.getByRole('link', { name: /Leer la guía/ })).toHaveAttribute('href', '/guias/calientamanos-recargables')
    const banner = screen.getByRole('heading', { level: 2, name: 'Guía 1' }).closest('section')!
    expect(banner.querySelector('img')).toHaveAttribute('fetchpriority', 'high')
    const more = screen.getByRole('region', { name: 'Más guías recientes' })
    const cards = within(more).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(cards).toEqual(['Guía 2', 'Guía 3', 'Guía 4'])
    expect(within(more).getByRole('link', { name: 'Guía 2' })).toHaveAttribute('href', '/guias/b')
    expect(within(more).getByRole('link', { name: 'Ver todas las guías' })).toHaveAttribute('href', '/guias')
  })

  it('omits the row when there is only one guide', () => {
    render(<HomeGuides guides={five.slice(0, 1)} storeNames={['Amazon']} now={NOW} />)
    expect(screen.getByRole('link', { name: /Leer la guía/ })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Más guías recientes' })).toBeNull()
  })
})

describe('launch badge', () => {
  it('marks launch guides in the cards and the banner', () => {
    const g = (slug: string, kind: 'compra' | 'lanzamiento') => ({ ...guide(slug, slug), kind })
    render(<HomeGuides guides={[g('nueva', 'lanzamiento'), g('b', 'lanzamiento'), g('c', 'compra')]} storeNames={['Amazon']} now={NOW} />)
    expect(screen.getByText('Último lanzamiento · Hogar')).toBeInTheDocument()
    const more = screen.getByRole('region', { name: 'Más guías recientes' })
    expect(within(more).getAllByText('Lanzamiento')).toHaveLength(1)
  })

  it('a shopping guide keeps «Última guía» and no badge', () => {
    render(<HomeGuides guides={[guide('a', 'A')]} storeNames={['Amazon']} now={NOW} />)
    expect(screen.getByText('Última guía · Hogar')).toBeInTheDocument()
    expect(screen.queryByText('Lanzamiento')).toBeNull()
  })
})
