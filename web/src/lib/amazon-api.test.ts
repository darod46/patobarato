import { describe, expect, it } from 'vitest'
import { amazonApiData, discountPct } from './amazon-api'
import { FLAGS } from './flags'

const NOW = new Date('2026-12-07T12:00:00Z').getTime()
const fresh = '2026-12-07T09:00:00Z'

describe('amazonApiData', () => {
  it('returns the reading of the last 24 hours', () => {
    expect(
      amazonApiData({ api_price: '19.99', api_previous_price: '29.99', api_image_url: 'https://m.media-amazon.com/images/I/a.jpg', api_checked_at: fresh }, NOW),
    ).toEqual({ price: 19.99, previousPrice: 29.99, imageUrl: 'https://m.media-amazon.com/images/I/a.jpg', checkedAt: fresh, dealEndsAt: null, primeOnly: false })
  })

  it('returns nothing without a reading or with one of 24 hours or more', () => {
    expect(amazonApiData({}, NOW)).toBeNull()
    expect(amazonApiData({ api_price: 10, api_checked_at: null }, NOW)).toBeNull()
    expect(amazonApiData({ api_price: 10, api_checked_at: '2026-12-06T12:00:00Z' }, NOW)).toBeNull()
    expect(amazonApiData({ api_price: 10, api_checked_at: 'not a date' }, NOW)).toBeNull()
  })

  it('returns nothing while the flag is off', () => {
    FLAGS.amazonPrices = false
    expect(amazonApiData({ api_price: 10, api_checked_at: fresh }, NOW)).toBeNull()
  })

  it('keeps the photo of a product the API reports without a price', () => {
    expect(amazonApiData({ api_price: null, api_previous_price: 30, api_image_url: 'https://m.media-amazon.com/images/I/a.jpg', api_checked_at: fresh }, NOW)).toEqual({
      price: null,
      previousPrice: null,
      imageUrl: 'https://m.media-amazon.com/images/I/a.jpg',
      checkedAt: fresh,
      dealEndsAt: null,
      primeOnly: false,
    })
  })

  it('drops a reference price that is not above the price', () => {
    expect(amazonApiData({ api_price: 20, api_previous_price: 20, api_checked_at: fresh }, NOW)?.previousPrice).toBeNull()
  })
})

describe('discountPct', () => {
  it('rounds the percentage and is null without a real discount', () => {
    expect(discountPct(19.99, 29.99)).toBe(33)
    expect(discountPct(20, null)).toBeNull()
    expect(discountPct(20, 20)).toBeNull()
  })
})

describe("amazonApiData: the end of Amazon's promotion", () => {
  const row = { api_price: 20, api_previous_price: 30, api_checked_at: fresh }

  it('carries the end time while the promotion runs, and whether it is for Prime only', () => {
    const data = amazonApiData({ ...row, api_deal_ends_at: '2026-12-07T22:59:00Z', api_deal_access: 'PRIME_EXCLUSIVE' }, NOW)
    expect(data).toMatchObject({ price: 20, dealEndsAt: '2026-12-07T22:59:00Z', primeOnly: true })
    expect(amazonApiData({ ...row, api_deal_ends_at: '2026-12-07T22:59:00Z', api_deal_access: 'ALL' }, NOW)?.primeOnly).toBe(false)
    expect(amazonApiData(row, NOW)).toMatchObject({ dealEndsAt: null, primeOnly: false })
  })

  it("shows no price once the promotion has ended: that price is no longer Amazon's", () => {
    const over = amazonApiData({ ...row, api_image_url: 'https://m.media-amazon.com/images/I/a.jpg', api_deal_ends_at: '2026-12-07T11:00:00Z' }, NOW)
    expect(over).toMatchObject({ price: null, previousPrice: null, dealEndsAt: null, imageUrl: 'https://m.media-amazon.com/images/I/a.jpg' })
  })

  it('ignores an end time that is not a date', () => {
    expect(amazonApiData({ ...row, api_deal_ends_at: 'pronto' }, NOW)).toMatchObject({ price: 20, dealEndsAt: null })
  })
})
