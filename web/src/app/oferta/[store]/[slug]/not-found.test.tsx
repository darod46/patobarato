import { describe, expect, it, vi } from 'vitest'
import { DealCard } from '../../../../components/DealCard'
import { fetchDeals } from '../../../../lib/deals'
import { payloadKeys, propsOf } from '../../../../test-utils/clientProps'
import type { Deal } from '../../../../lib/types'
import ProductNotFound, { metadata } from './not-found'

vi.mock('../../../../lib/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('../../../../lib/deals', () => ({ fetchDeals: vi.fn() }))

const deal = (id: number): Deal => ({
  publicationId: id, status: 'active', endedAt: null, publishedAt: '2026-11-04T11:55:00Z', price: 10,
  previousPrice: null, coupon: null, hashtags: ['hogar'], affiliateUrl: 'https://amzn.to/x', title: `Chollo ${id}`,
  imageUrl: null, asin: `B00000000${id}`, country: 'es', store: 'amazon', productId: id, discountPct: null,
  previousMinPrice: null, isLowest: false, priceBeforeCoupon: false, description: 'Texto largo',
})

describe('deal not-found', () => {
  it('is not indexed', () => {
    expect(metadata.robots).toEqual({ index: false })
  })

  // Next writes a route's not-found boundary into the HTML of every page of the route: its five cards must
  // carry only what a card shows.
  it('hands each card only what it shows, not the description or the affiliate URL', async () => {
    vi.mocked(fetchDeals).mockResolvedValue({ deals: [1, 2, 3, 4, 5, 6].map(deal), hasMore: true })
    const card = propsOf(await ProductNotFound(), DealCard)
    const keys = payloadKeys(card.deal)
    for (const key of ['affiliateUrl', 'description', 'hashtags', 'productId', 'country']) expect(keys.has(key)).toBe(false)
    expect(card.deal.title).toMatch(/^Chollo \d$/)
  })

  it('renders without deals when they cannot be read', async () => {
    vi.mocked(fetchDeals).mockRejectedValue(new Error('down'))
    const tree = await ProductNotFound()
    expect(() => propsOf(tree, DealCard)).toThrow('component not found in tree')
  })
})
