import { describe, expect, it } from 'vitest'
import { toCardDeal, toCardDeals } from './card-deal'
import type { Deal } from './types'

const deal: Deal = {
  publicationId: 1, status: 'active', endedAt: null,
  publishedAt: '2026-11-04T11:19:00Z',
  price: 13.9,
  previousPrice: 22.9,
  coupon: 'Cupón 5 %',
  hashtags: ['hogar'],
  affiliateUrl: 'https://s.click.aliexpress.com/s/' + 'x'.repeat(900),
  title: 'Freidora de aire',
  imageUrl: 'https://img/x.jpg',
  asin: 'B0ABCDEF12',
  country: 'ES',
  store: 'amazon',
  productId: 7,
  discountPct: 39,
  previousMinPrice: 15,
  isLowest: true,
  priceBeforeCoupon: false,
  slug: 'freidora-de-aire',
  description: 'Una descripción larga que la tarjeta no muestra.',
  category: 'hogar',
  priceHidden: true,
}

describe('toCardDeal', () => {
  it('keeps exactly what a deal card shows and links to', () => {
    expect(toCardDeal(deal)).toEqual({
      publicationId: 1,
      publishedAt: '2026-11-04T11:19:00Z',
      price: 13.9,
      previousPrice: 22.9,
      coupon: 'Cupón 5 %',
      title: 'Freidora de aire',
      imageUrl: 'https://img/x.jpg',
      asin: 'B0ABCDEF12',
      store: 'amazon',
      discountPct: 39,
      isLowest: true,
      priceBeforeCoupon: false,
      slug: 'freidora-de-aire',
      priceHidden: true,
    })
  })

  it('leaves out the optional fields a deal does not have', () => {
    const { slug: _s, priceHidden: _p, ...plain } = deal
    const card = toCardDeal(plain)
    expect('slug' in card).toBe(false)
    expect('priceHidden' in card).toBe(false)
  })

  it('maps a list', () => {
    expect(toCardDeals([deal, { ...deal, publicationId: 2 }]).map((d) => d.publicationId)).toEqual([1, 2])
  })
})
