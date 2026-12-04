import { describe, expect, it } from 'vitest'
import { fakeClient } from '../test-utils/fakeClient'
import { FLAGS } from './flags'
import { fetchPriceHistory, summarizePriceHistory } from './price-history'

describe('fetchPriceHistory', () => {
  it('reads the product publications in the country, oldest first', async () => {
    const { client, calls } = fakeClient({
      data: [
        { published_at: '2026-10-01T10:00:00Z', price: '59.99' },
        { published_at: '2026-11-20T10:00:00Z', price: 49.5 },
      ],
      error: null,
    })
    const points = await fetchPriceHistory(client, 7, 'ES', 'aliexpress')
    expect(calls).toEqual([
      ['from', ['web_price_history']],
      ['select', ['published_at,price']],
      ['eq', ['product_id', 7]],
      ['eq', ['country', 'ES']],
      ['order', ['published_at', { ascending: true }]],
      ['limit', [100]],
    ])
    expect(points).toEqual([
      { publishedAt: '2026-10-01T10:00:00Z', price: 59.99 },
      { publishedAt: '2026-11-20T10:00:00Z', price: 49.5 },
    ])
  })

  it('drops the prices of stores whose prices the web may not show (Amazon in review mode)', async () => {
    FLAGS.amazonPrices = false
    const { client } = fakeClient({ data: [{ published_at: '2026-10-01T10:00:00Z', price: 20 }], error: null })
    expect(await fetchPriceHistory(client, 7, 'ES', 'amazon')).toEqual([{ publishedAt: '2026-10-01T10:00:00Z', price: null }])
  })
})

describe('summarizePriceHistory', () => {
  const p = (publishedAt: string, price: number | null) => ({ publishedAt, price })

  it('counts publications and finds the first, the lowest and the highest price (earliest on ties)', () => {
    const s = summarizePriceHistory([
      p('2026-09-01T10:00:00Z', 60),
      p('2026-10-01T10:00:00Z', 45),
      p('2026-11-01T10:00:00Z', 70),
      p('2026-11-20T10:00:00Z', 45),
    ])
    expect(s).toEqual({
      count: 4,
      first: '2026-09-01T10:00:00Z',
      lowest: { price: 45, at: '2026-10-01T10:00:00Z' },
      highest: { price: 70, at: '2026-11-01T10:00:00Z' },
      currentIsLowest: true,
    })
  })

  it('has no prices when they are hidden, and nothing without publications', () => {
    expect(summarizePriceHistory([p('2026-09-01T10:00:00Z', null), p('2026-10-01T10:00:00Z', null)])).toEqual({
      count: 2,
      first: '2026-09-01T10:00:00Z',
      lowest: null,
      highest: null,
      currentIsLowest: false,
    })
    expect(summarizePriceHistory([])).toBeNull()
  })

  it('says the current price is the lowest only when the last publication matches the minimum', () => {
    expect(summarizePriceHistory([p('2026-09-01T10:00:00Z', 40), p('2026-10-01T10:00:00Z', 45)])!.currentIsLowest).toBe(false)
    expect(summarizePriceHistory([p('2026-09-01T10:00:00Z', 40)])!.currentIsLowest).toBe(false)
  })
})
