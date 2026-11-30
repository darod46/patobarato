import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CouponCode, couponCode } from './CouponCode'

afterEach(() => vi.unstubAllGlobals())

describe('couponCode', () => {
  it.each([
    ['ESBF02', 'ESBF02'],
    ['IFPGXPMU', 'IFPGXPMU'],
    ['Código PATO5', 'PATO5'],
    ['Cupón: AEES20 (pedido mínimo)', 'AEES20'],
    ['y pagando con PayPal', null],
    ['39 €', null],
    ['activo, aprovecha', null],
    ['Cupón 5 %', null],
  ])('%s → %s', (text, code) => {
    expect(couponCode(text)).toBe(code)
  })
})

describe('CouponCode', () => {
  it('shows the code, not selectable and without its own copy button', () => {
    render(<CouponCode coupon="Código PATO5" />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('PATO5').className).toContain('select-none')
    expect(screen.getByTestId('coupon')).toHaveTextContent('se copia al pulsar el botón')
  })

  it('shows free text as a visible note, not a button', () => {
    render(<CouponCode coupon="y pagando con PayPal" />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByTestId('coupon')).toHaveTextContent('Cupón: y pagando con PayPal')
  })
})
