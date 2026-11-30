import { describe, expect, it } from 'vitest'
import {
  monthLabel,
  sortStoreCoupons,
  storeCouponsDescription,
  storeCouponsFaq,
  storeCouponsHeading,
  storeCouponsPath,
} from './store-coupons'
import type { Coupon } from './types'

const c = (id: number, minPurchase: number | null, discountAmount: number | null): Coupon => ({
  id,
  store: 'aliexpress',
  code: `C${id}`,
  title: 't',
  conditions: null,
  url: null,
  startsAt: '2026-11-01T00:00:00Z',
  expiresAt: null,
  discountAmount,
  discountPct: null,
  minPurchase,
  eventId: null,
})

describe('store coupons', () => {
  it('builds the path and the month heading in Madrid time', () => {
    expect(storeCouponsPath('aliexpress')).toBe('/cupones/aliexpress')
    expect(monthLabel(new Date('2026-11-30T23:30:00Z'))).toBe('diciembre 2026')
    expect(storeCouponsHeading('aliexpress', new Date('2026-12-15T10:00:00Z'))).toBe('Cupones AliExpress diciembre 2026')
  })

  it('orders by minimum purchase, then by the larger discount, unknown values last', () => {
    const out = sortStoreCoupons([c(1, 100, 15), c(2, null, null), c(3, 13, 2), c(4, 100, 20), c(5, null, 5)])
    expect(out.map((x) => x.id)).toEqual([5, 3, 4, 1, 2])
  })

  it('states only the count it has', () => {
    expect(storeCouponsDescription('aliexpress', 51)).toMatch(/^51 códigos de descuento vigentes de AliExpress/)
    expect(storeCouponsDescription('aliexpress', 1)).toMatch(/^1 código de descuento vigente de AliExpress/)
    expect(storeCouponsDescription('aliexpress', 0)).toContain('no hay ninguno vigente')
  })

  it('has an FAQ without claims it cannot back', () => {
    const text = storeCouponsFaq('aliexpress').map((f) => f.q + f.aMd).join(' ')
    expect(text).not.toMatch(/comprobad|probad|mejor|garantiz/i)
  })
})
