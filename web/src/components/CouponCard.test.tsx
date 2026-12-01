import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Coupon } from '../lib/types'
import { CouponCard, splitCouponTitle } from './CouponCard'

const coupon: Coupon = {
  id: 1,
  store: 'aliexpress',
  code: 'PATO6',
  title: '−6 € en 40 €',
  conditions: 'Todos los productos. Un uso por cuenta.',
  url: 'https://s.click.aliexpress.com/x',
  startsAt: '2026-11-01T00:00:00Z',
  expiresAt: '2026-11-11T22:59:00Z',
  discountAmount: null, discountPct: null, minPurchase: null, eventId: null,
}

afterEach(() => vi.unstubAllGlobals())

describe('CouponCard', () => {
  it('shows title, code, store, expiry and conditions, with one store button and no separate copy button', () => {
    render(<CouponCard coupon={coupon} />)
    expect(screen.getByText('−6 €')).toBeInTheDocument()
    expect(screen.getByText('en 40 €')).toBeInTheDocument()
    expect(screen.getByText('PATO6')).toBeInTheDocument()
    expect(screen.getByText('AliExpress')).toBeInTheDocument()
    expect(screen.getByText(/Caduca 11 nov/)).toBeInTheDocument()
    expect(screen.getByText('Todos los productos. Un uso por cuenta.')).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'Copiar código e ir a AliExpress' })
    expect(link).toHaveAttribute('href', coupon.url)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'sponsored noopener noreferrer')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('the code cannot be selected by hand', () => {
    render(<CouponCard coupon={coupon} />)
    expect(screen.getByText('PATO6').className).toContain('select-none')
  })

  it('the store button copies the code as it opens the store', async () => {
    const writeText = vi.fn(async () => {})
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    render(<CouponCard coupon={coupon} />)
    const link = screen.getByRole('link', { name: 'Copiar código e ir a AliExpress' })
    link.addEventListener('click', (e) => e.preventDefault()) // jsdom cannot open tabs
    await userEvent.click(link)
    expect(writeText).toHaveBeenCalledWith('PATO6')
    expect(screen.getByRole('link', { name: 'Código copiado' })).toBeInTheDocument()
  })

  it('without a store link the button only copies, and nothing fails without a clipboard', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: undefined })
    render(<CouponCard coupon={{ ...coupon, url: null, expiresAt: null }} />)
    await userEvent.click(screen.getByRole('button', { name: 'Copiar código' }))
    expect(screen.getByRole('button', { name: 'Copiar código' })).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.queryByText(/Caduca/)).toBeNull()
  })
})

describe('CouponCard with a group of codes', () => {
  const other = (id: number, code: string): Coupon => ({ ...coupon, id, code })
  it('lists every code and the button copies the one selected', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    render(<CouponCard coupon={coupon} others={[other(2, 'PATO6B'), other(3, 'PATO6C')]} />)
    expect(screen.getByText(/3 códigos con este descuento/)).toBeInTheDocument()
    const chip = screen.getByRole('button', { name: 'PATO6B' })
    expect(screen.getByRole('button', { name: 'PATO6' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(chip)
    expect(chip).toHaveAttribute('aria-pressed', 'true')
    const link = screen.getByRole('link', { name: 'Copiar código e ir a AliExpress' })
    link.addEventListener('click', (e) => e.preventDefault())
    await userEvent.click(link)
    expect(writeText).toHaveBeenCalledWith('PATO6B')
  })

  it('splits the amount from its condition and keeps each figure with its unit', () => {
    expect(splitCouponTitle('−2 € en pedidos desde 13 €')).toEqual({ amount: '−2\u00a0€', condition: 'en pedidos desde 13\u00a0€' })
    expect(splitCouponTitle('Envío gratis')).toEqual({ amount: 'Envío gratis', condition: '' })
  })

  it('shows the code in the corner only for a single code (a group lists them all)', () => {
    render(<CouponCard coupon={coupon} others={[{ ...coupon, id: 2, code: 'PATO7' }]} />)
    expect(screen.getAllByText('PATO6')).toHaveLength(1)
  })
})
