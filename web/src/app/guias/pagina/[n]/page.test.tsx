import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchGuides } from '../../../../lib/guides-data'
import { fetchStores } from '../../../../lib/stores-data'
import type { GuideSummary } from '../../../../lib/types'
import GuidesPageN, { generateMetadata } from './page'

vi.mock('../../../../lib/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('../../../../lib/guides-data', () => ({ fetchGuides: vi.fn() }))
vi.mock('../../../../lib/stores-data', () => ({ fetchStores: vi.fn() }))
const notFoundError = new Error('NEXT_NOT_FOUND')
const redirectError = new Error('NEXT_REDIRECT')
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw notFoundError
  },
  permanentRedirect: (to: string) => {
    redirectError.message = `NEXT_REDIRECT ${to}`
    throw redirectError
  },
}))

const guide = (i: number): GuideSummary => ({
  slug: `g${i}`,
  title: `Guía ${i}`,
  subtitle: null,
  category: 'Hogar',
  author: 'el Pato',
  readingMinutes: 5,
  publishedAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  items: 5,
  pricesCheckedAt: null,
  kind: 'compra',
})
const props = (n: string) => ({ params: Promise.resolve({ n }) })

beforeEach(() => {
  vi.mocked(fetchGuides).mockReset().mockResolvedValue(Array.from({ length: 50 }, (_, i) => guide(i + 1)))
  vi.mocked(fetchStores).mockReset().mockResolvedValue([])
})

describe('GuidesPageN', () => {
  it('shows the guides of its page with links back and forward', async () => {
    render(await GuidesPageN(props('2')))
    expect(screen.getByRole('heading', { level: 1, name: 'Guías de compra · página 2' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Guía 25' })).toHaveAttribute('href', '/guias/g25')
    expect(screen.getByRole('link', { name: 'Guía 48' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Guía 24' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Guía 49' })).toBeNull()
    expect(screen.getByRole('link', { name: /Anterior/ })).toHaveAttribute('href', '/guias')
    expect(screen.getByRole('link', { name: /Siguiente/ })).toHaveAttribute('href', '/guias/pagina/3')
  })

  it('the last page has the remaining guides and no «Siguiente»', async () => {
    render(await GuidesPageN(props('3')))
    expect(screen.getByRole('link', { name: 'Guía 50' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Siguiente/ })).toBeNull()
  })

  it('redirects page 1 to /guias and 404s past the end or on junk', async () => {
    await expect(GuidesPageN(props('1'))).rejects.toThrow('NEXT_REDIRECT /guias')
    await expect(GuidesPageN(props('4'))).rejects.toBe(notFoundError)
    await expect(GuidesPageN(props('dos'))).rejects.toBe(notFoundError)
    await expect(GuidesPageN(props('02x'))).rejects.toBe(notFoundError)
  })

  it('has its own canonical and title, indexable', async () => {
    const meta = await generateMetadata(props('2'))
    expect(meta.title).toBe('Guías de compra · página 2 · PatoBarato')
    expect(meta.alternates?.canonical).toBe('/guias/pagina/2')
    expect(meta.robots).toBeUndefined()
  })
})
