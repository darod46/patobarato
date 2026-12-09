import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Deal } from '../lib/types'
import { formatPrice } from '../lib/format'
import { productPath } from '../lib/urls'
import { DealCard } from './DealCard'

const now = new Date('2026-11-04T12:00:00Z')

const full: Deal = {
  publicationId: 1, status: 'active', endedAt: null,
  publishedAt: '2026-11-04T11:55:00Z',
  price: 29.99,
  previousPrice: 49.99,
  coupon: 'Cupón 5 €',
  hashtags: ['sony'],
  affiliateUrl: 'https://amzn.to/abc',
  title: 'Auriculares Sony',
  imageUrl: 'https://img.example/a.jpg',
  asin: 'B000000001',
  country: 'es',
  store: 'amazon',
  productId: 7,
  discountPct: 35,
  previousMinPrice: 31.5,
  isLowest: true,
  priceBeforeCoupon: false,
}

const minimal: Deal = {
  ...full,
  previousPrice: null,
  coupon: null,
  hashtags: [],
  imageUrl: null,
  discountPct: null,
  previousMinPrice: null,
  isLowest: false,
  priceBeforeCoupon: false,
}

describe('DealCard', () => {
  it('shows a category illustration edge to edge and a product photo inset', () => {
    const { rerender } = render(<DealCard deal={{ ...full, imageUrl: '/categorias/hogar.jpeg' }} now={now} />)
    expect(screen.getByRole('img')).toHaveClass('object-cover')
    expect(screen.getByRole('img')).not.toHaveClass('mix-blend-multiply')
    rerender(<DealCard deal={full} now={now} />)
    expect(screen.getByRole('img')).toHaveClass('object-contain', 'mix-blend-multiply')
  })

  it('renders a full deal as a single link to the product page', () => {
    render(<DealCard deal={full} now={now} />)
    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(1)
    expect(links[0]).toHaveAttribute('href', productPath(full))
    expect(links[0]).toHaveAccessibleName(/Auriculares Sony/)
    expect(screen.getByText('Auriculares Sony')).toBeInTheDocument()
    expect(screen.getByText(formatPrice(29.99), { normalizer: (t) => t })).toBeInTheDocument()
    const prev = screen.getByText(formatPrice(49.99), { normalizer: (t) => t })
    expect(prev.tagName).toBe('S')
    expect(prev).toHaveClass('text-muted')
    expect(screen.getByText('-35%')).toBeInTheDocument()
    expect(screen.queryByText('Cupón 5 €')).toBeNull() // the code is on the product page; the card only has the chip
    expect(screen.getByTestId('coupon-chip')).toHaveTextContent('Cupón')
    expect(screen.getByText('Mínimo histórico')).toBeInTheDocument()
    expect(screen.getByText('Ver chollo')).toBeInTheDocument()
    expect(screen.getByText('Amazon')).toBeInTheDocument()
    expect(screen.getByText('hace 5 min')).toBeInTheDocument()
    const img = screen.getByRole('img')
    expect(img).toHaveAttribute('src', full.imageUrl)
    expect(img).toHaveAttribute('alt', full.title)
    expect(img).not.toHaveAttribute('data-placeholder')
    expect(img).toHaveAttribute('width', '320')
    expect(img).toHaveAttribute('height', '320')
    expect(img).toHaveAttribute('loading', 'lazy')
  })

  it('labels a price before its coupon with "antes del cupón"', () => {
    render(<DealCard deal={{ ...full, coupon: 'AEES03', priceBeforeCoupon: true }} now={now} />)
    expect(screen.getByTestId('price-before-coupon')).toHaveTextContent('antes del cupón')
  })

  it('has no label for a plain price, nor without a coupon to apply', () => {
    const { unmount } = render(<DealCard deal={full} now={now} />)
    expect(screen.queryByTestId('price-before-coupon')).toBeNull()
    unmount()
    render(<DealCard deal={{ ...full, coupon: null, priceBeforeCoupon: true }} now={now} />)
    expect(screen.queryByTestId('price-before-coupon')).toBeNull()
  })

  it('shows the discount from the view, not recomputed from prices', () => {
    render(<DealCard deal={{ ...full, discountPct: null }} now={now} />)
    expect(screen.queryByText(/%/)).toBeNull()
  })

  it('has no Amazon button and no hashtag buttons', () => {
    const { container } = render(<DealCard deal={full} now={now} />)
    expect(container.textContent).not.toContain('Ver en Amazon')
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(container.textContent).not.toContain('#sony')
  })

  it('renders a minimal deal with placeholder', () => {
    const { container } = render(<DealCard deal={minimal} now={now} />)
    expect(screen.getByRole('img')).toHaveAttribute('src', '/pato-placeholder.svg')
    expect(screen.getByRole('img')).toHaveAttribute('data-placeholder', 'true')
    expect(screen.getByRole('img')).toHaveAttribute('width', '320')
    expect(screen.getByRole('img')).toHaveAttribute('height', '320')
    expect(screen.getByRole('img')).toHaveAttribute('loading', 'lazy')
    expect(container.textContent).not.toContain('%')
    expect(container.querySelector('s')).toBeNull()
    expect(screen.queryByTestId('coupon')).toBeNull()
    expect(screen.queryByTestId('coupon-chip')).toBeNull()
    expect(screen.queryByText('Mínimo histórico')).toBeNull()
  })

  it('falls back to the placeholder when the image fails', () => {
    render(<DealCard deal={full} now={now} />)
    const img = screen.getByRole('img')
    img.dispatchEvent(new Event('error'))
    return vi.waitFor(() => expect(img).toHaveAttribute('src', '/pato-placeholder.svg'))
  })

  it('shows when Amazon\'s API reported the price, only on deals that carry that time', () => {
    const { unmount } = render(<DealCard deal={{ ...full, priceCheckedAt: '2026-12-07T12:05:00Z' }} now={now} />)
    expect(screen.getByTestId('price-checked-at')).toHaveTextContent('Precio a 7 dic, 13:05')
    unmount()
    render(<DealCard deal={full} now={now} />)
    expect(screen.queryByTestId('price-checked-at')).not.toBeInTheDocument()
  })

  it('says when the promotion ends while it is running, and nothing once it is over', () => {
    const { unmount } = render(<DealCard deal={{ ...full, dealEndsAt: '2026-11-04T22:59:00Z' }} now={now} />)
    expect(screen.getByTestId('deal-ends')).toHaveTextContent('Termina hoy a las 23:59')
    unmount()
    render(<DealCard deal={{ ...full, dealEndsAt: '2026-11-04T11:00:00Z' }} now={now} />)
    expect(screen.queryByTestId('deal-ends')).not.toBeInTheDocument()
  })
})
