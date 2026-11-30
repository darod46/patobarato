import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Coupon } from '../lib/types'
import { CouponsBlock } from './CouponsBlock'

const c = (id: number, store: string): Coupon => ({
  id, store, code: `C${id}`, title: `Cupón ${id}`, conditions: null, url: null, startsAt: '2026-11-01T00:00:00Z', expiresAt: null, discountAmount: null, discountPct: null, minPurchase: null, eventId: null,
})

describe('CouponsBlock', () => {
  it('renders nothing without coupons', () => {
    const { container } = render(<CouponsBlock coupons={[]} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('names the stores present, shows at most 4 and links to the coupons page', () => {
    render(<CouponsBlock coupons={[c(1, 'aliexpress'), c(2, 'pccomponentes'), c(3, 'aliexpress'), c(4, 'aliexpress'), c(5, 'aliexpress')]} />)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Cupones de AliExpress y PcComponentes')
    expect(screen.getAllByRole('article')).toHaveLength(4)
    expect(screen.getByRole('link', { name: 'Todos los cupones' })).toHaveAttribute('href', '/cupones')
  })
})

describe('CouponsBlock see-all button', () => {
  it('links to /cupones with the count when there are more coupons than shown', () => {
    const make = (id: number): Coupon => ({
      id, store: 'aliexpress', code: `C${id}`, title: `t${id}`, conditions: null, url: null,
      startsAt: '2026-11-01T00:00:00Z', expiresAt: null, discountAmount: null, discountPct: null, minPurchase: null, eventId: null,
    })
    render(<CouponsBlock coupons={[1, 2, 3, 4, 5, 6].map(make)} />)
    expect(screen.getByRole('link', { name: 'Ver todos los cupones (6)' })).toHaveAttribute('href', '/cupones')
  })
})

describe('CouponsBlock groups', () => {
  it('shows one card per discount with only its first code, smallest minimum purchase first', () => {
    const make = (id: number, min: number): Coupon => ({
      id, store: 'aliexpress', code: `C${id}`, title: `−2 € en ${min} €`, conditions: null, url: null,
      startsAt: '2026-11-01T00:00:00Z', expiresAt: null, discountAmount: 2, discountPct: null, minPurchase: min, eventId: null,
    })
    const { container } = render(<CouponsBlock coupons={[make(1, 39), make(2, 13), make(3, 13), make(4, 65), make(5, 99), make(6, 120)]} />)
    expect([...container.querySelectorAll('code')].map((n) => n.textContent)).toEqual(['C2', 'C1', 'C4', 'C5'])
    expect(screen.queryByText(/códigos con este descuento/)).toBeNull()
  })
})
