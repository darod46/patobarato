import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { fakeClient, type FakeResult as Result } from '../test-utils/fakeClient'
import {
  fetchAllDealRefs,
  fetchDealByProduct,
  fetchDeals,
  fetchHashtagCount,
  fetchHashtagCounts,
  fetchHashtags,
  fetchLatestDeal,
  fetchRelatedDeals,
  isDealIndexable,
  parseDealSort,
} from './deals'

const row = (i: number) => ({
  publication_id: i,
  published_at: '2026-11-04T10:00:00Z',
  price: '29.99',
  previous_price: '49.99',
  coupon: null,
  hashtags: ['lego'],
  affiliate_url: 'https://amzn.to/x',
  title: `Item ${i}`,
  image_url: null,
  asin: 'B000000000',
  country: 'ES',
  store: 'amazon',
  product_id: i,
  discount_pct: 40,
  previous_min_price: '34.99',
  is_lowest: true,
})

/** What the bot stores from Amazon's API (the views add it to Amazon rows), read a moment ago. */
const apiReading = () => ({
  api_price: '27.50',
  api_previous_price: '55.00',
  api_image_url: 'https://m.media-amazon.com/images/I/71api._SL500_.jpg',
  api_checked_at: new Date(Date.now() - 3_600_000).toISOString(),
})

describe('fetchDeals', () => {
  it('shows of an Amazon deal the price and photo its API reported, never the published ones', async () => {
    const reading = apiReading()
    const { client } = fakeClient({ data: [{ ...row(1), coupon: 'PATO5', image_url: 'https://m.media-amazon.com/images/I/page.jpg', ...reading }], error: null })
    const { deals } = await fetchDeals(client, { page: 0 })
    expect(deals[0]).toMatchObject({
      price: 27.5,
      previousPrice: 55,
      discountPct: 50,
      previousMinPrice: null,
      isLowest: false,
      priceBeforeCoupon: true,
      imageUrl: reading.api_image_url,
      priceCheckedAt: reading.api_checked_at,
    })
    expect(deals[0].priceHidden).toBeUndefined()
  })

  it('hides the price of an Amazon deal without an API reading of the last 24 hours, or already ended', async () => {
    const stale = { ...apiReading(), api_checked_at: new Date(Date.now() - 25 * 3_600_000).toISOString() }
    const { client } = fakeClient({
      data: [row(1), { ...row(2), ...stale }, { ...row(3), ...apiReading(), api_price: null }, { ...row(4), ...apiReading(), status: 'ended' }],
      error: null,
    })
    const { deals } = await fetchDeals(client, { page: 0 })
    for (const deal of deals) {
      expect(deal).toMatchObject({ price: 0, previousPrice: null, discountPct: null, isLowest: false, priceHidden: true })
      expect(deal.priceCheckedAt).toBeUndefined()
    }
    // The photo is the API's while its reading is fresh, even without a price.
    expect(deals.map((d) => d.imageUrl)).toEqual([
      '/categorias/general.jpeg',
      '/categorias/general.jpeg',
      'https://m.media-amazon.com/images/I/71api._SL500_.jpg',
      'https://m.media-amazon.com/images/I/71api._SL500_.jpg',
    ])
  })

  it('maps brand, type, model and the buying notes, and leaves them out when empty or malformed', async () => {
    const notes = { for: ['Hogares de tres o cuatro personas', ' '], not_for: ['Familias grandes'], check: ['Que te cabe', 7] }
    const { client } = fakeClient({
      data: [
        { ...row(1), brand: ' Cosori ', product_type: 'freidora de aire', model: 'CP158-AF', buy_notes: notes },
        { ...row(2), brand: '', product_type: null, buy_notes: JSON.stringify({ for: ['Quien cocina a diario'] }) },
        { ...row(3), buy_notes: { for: [], not_for: [], check: [] } },
        { ...row(4), buy_notes: 'no es json' },
      ],
      error: null,
    })
    const { deals } = await fetchDeals(client, { page: 0 })
    expect(deals[0]).toMatchObject({
      brand: 'Cosori',
      productType: 'freidora de aire',
      model: 'CP158-AF',
      buyNotes: { forWhom: ['Hogares de tres o cuatro personas'], notFor: ['Familias grandes'], check: ['Que te cabe'] },
    })
    expect(deals[1].buyNotes).toEqual({ forWhom: ['Quien cocina a diario'], notFor: [], check: [] })
    expect('brand' in deals[1] || 'productType' in deals[1]).toBe(false)
    expect(deals[2].buyNotes).toBeUndefined()
    expect(deals[3].buyNotes).toBeUndefined()
  })

  it('carries the end of the Amazon promotion and hides the price once it is over', async () => {
    const soon = new Date(Date.now() + 3 * 3_600_000).toISOString()
    const past = new Date(Date.now() - 60_000).toISOString()
    const { client } = fakeClient({
      data: [
        { ...row(1), ...apiReading(), api_deal_ends_at: soon, api_deal_access: 'PRIME_EXCLUSIVE' },
        { ...row(2), ...apiReading(), api_deal_ends_at: past, api_deal_access: 'ALL' },
        { ...row(3), store: 'aliexpress', api_deal_ends_at: soon },
      ],
      error: null,
    })
    const { deals } = await fetchDeals(client, { page: 0 })
    expect(deals[0]).toMatchObject({ price: 27.5, dealEndsAt: soon, primeOnly: true })
    expect(deals[1]).toMatchObject({ price: 0, priceHidden: true })
    expect(deals[1].dealEndsAt).toBeUndefined()
    expect(deals[2].dealEndsAt).toBeUndefined()
  })

  it('keeps the published prices of the other stores', async () => {
    const { client } = fakeClient({ data: [{ ...row(1), store: 'aliexpress', ...apiReading() }], error: null })
    const { deals } = await fetchDeals(client, { page: 0 })
    expect(deals[0]).toMatchObject({ price: 29.99, previousPrice: 49.99, discountPct: 40, previousMinPrice: 34.99, isLowest: true })
    expect(deals[0].priceCheckedAt).toBeUndefined()
  })

  it('keeps the store title next to the short web title, only when they differ', async () => {
    const long = 'Bosch IXO8 atornillador a batería (incl. set de 10 puntas), 06039E0000'
    const { client } = fakeClient({
      data: [{ ...row(0), short_title: 'Atornillador Bosch IXO 8', title: long }, { ...row(1), short_title: null }, { ...row(2), short_title: ' Item 2 ' }],
      error: null,
    })
    const { deals } = await fetchDeals(client, { page: 0 })
    expect(deals[0]).toMatchObject({ title: 'Atornillador Bosch IXO 8', storeTitle: long })
    expect('storeTitle' in deals[1]).toBe(false)
    expect('storeTitle' in deals[2]).toBe(false)
  })

  it('never exposes an Amazon-hosted image: Amazon deals get their category art, other stores keep theirs', async () => {
    const amazon = { ...row(1), hashtags: ['#hogar'], image_url: 'https://m.media-amazon.com/images/I/71abc.jpg' }
    const ali = { ...row(2), store: 'aliexpress', image_url: 'https://ae-pic-a1.aliexpress-media.com/kf/x.jpg' }
    const { client } = fakeClient({ data: [amazon, ali], error: null })
    const { deals } = await fetchDeals(client, { page: 0 })
    expect(deals[0].imageUrl).not.toMatch(/amazon/)
    expect(deals[0].imageUrl).toBe('/categorias/hogar.jpeg')
    expect(deals[1].imageUrl).toBe('https://ae-pic-a1.aliexpress-media.com/kf/x.jpg')
  })

  it('filters by hashtags or date range', async () => {
    const { client, calls } = fakeClient({ data: [], error: null })
    await fetchDeals(client, { page: 0, event: { hashtags: ['blackfriday', 'bf'], stores: [], from: '2026-11-27', to: '2026-11-29' } })
    expect(calls).toContainEqual([
      'or',
      ['hashtags.ov.{blackfriday,bf},and(published_at.gte.2026-11-26T23:00:00.000Z,published_at.lte.2026-11-29T22:59:59.000Z)'],
    ])
    expect(calls.map((c) => c[0])).not.toContain('in')
  })

  it('limits the date range to the event stores when hashtags are set', async () => {
    const { client, calls } = fakeClient({ data: [], error: null })
    await fetchDeals(client, {
      page: 0,
      event: { hashtags: ['blackfriday'], stores: ['amazon', 'pccomponentes'], from: '2026-11-27', to: '2026-11-29' },
    })
    expect(calls).toContainEqual([
      'or',
      [
        'hashtags.ov.{blackfriday},and(published_at.gte.2026-11-26T23:00:00.000Z,published_at.lte.2026-11-29T22:59:59.000Z,store.in.(amazon,pccomponentes))',
      ],
    ])
    expect(calls.map((c) => c[0])).not.toContain('in')
  })

  it('filters by range only when hashtags are empty', async () => {
    const { client, calls } = fakeClient({ data: [], error: null })
    await fetchDeals(client, { page: 0, event: { hashtags: [], stores: [], from: '2026-11-27', to: '2026-11-29' } })
    expect(calls).toContainEqual(['gte', ['published_at', '2026-11-26T23:00:00.000Z']])
    expect(calls).toContainEqual(['lte', ['published_at', '2026-11-29T22:59:59.000Z']])
    expect(calls.map((c) => c[0])).not.toContain('or')
    expect(calls.map((c) => c[0])).not.toContain('in')
  })

  it('filters by range and event stores when hashtags are empty', async () => {
    const { client, calls } = fakeClient({ data: [], error: null })
    await fetchDeals(client, { page: 0, event: { hashtags: [], stores: ['amazon'], from: '2026-11-27', to: '2026-11-29' } })
    expect(calls).toContainEqual(['gte', ['published_at', '2026-11-26T23:00:00.000Z']])
    expect(calls).toContainEqual(['lte', ['published_at', '2026-11-29T22:59:59.000Z']])
    expect(calls).toContainEqual(['in', ['store', ['amazon']]])
    expect(calls.map((c) => c[0])).not.toContain('or')
  })

  it('queries the first page with ordering and range, and detects more pages', async () => {
    const { client, calls } = fakeClient({ data: Array.from({ length: 25 }, (_, i) => ({ ...row(i), store: 'aliexpress' })), error: null })
    const { deals, hasMore } = await fetchDeals(client, { page: 0 })
    expect(calls).toEqual([
      ['from', ['web_deals']],
      ['select', ['*']],
      ['order', ['published_at', { ascending: false }]],
      ['order', ['publication_id', { ascending: false }]],
      ['range', [0, 24]],
    ])
    expect(hasMore).toBe(true)
    expect(deals).toHaveLength(24)
    expect(deals[0]).toEqual({
      publicationId: 0,
      publishedAt: '2026-11-04T10:00:00Z',
      price: 29.99,
      previousPrice: 49.99,
      coupon: null,
      hashtags: ['lego'],
      affiliateUrl: 'https://amzn.to/x',
      title: 'Item 0',
      imageUrl: null,
      asin: 'B000000000',
      country: 'ES',
      store: 'aliexpress',
      productId: 0,
      discountPct: 40,
      previousMinPrice: 34.99,
      isLowest: true,
      priceBeforeCoupon: false,
      status: 'active',
      endedAt: null,
      slug: null,
      description: null,
      category: null,
    })
  })

  it('filters by store', async () => {
    const { client, calls } = fakeClient({ data: [], error: null })
    await fetchDeals(client, { store: 'aliexpress', page: 0 })
    expect(calls).toContainEqual(['eq', ['store', 'aliexpress']])
  })

  it('does not filter by store by default', async () => {
    const { client, calls } = fakeClient({ data: [], error: null })
    await fetchDeals(client, { page: 0 })
    expect(calls.some(([n, a]) => n === 'eq' && a[0] === 'store')).toBe(false)
  })

  it('uses the page offset and reports no more pages', async () => {
    const { client, calls } = fakeClient({ data: [row(1)], error: null })
    const { hasMore } = await fetchDeals(client, { page: 2 })
    expect(calls).toContainEqual(['range', [48, 72]])
    expect(hasMore).toBe(false)
  })

  it('escapes and trims the search text', async () => {
    const { client, calls } = fakeClient({ data: [], error: null })
    await fetchDeals(client, { q: '  usb-c (2m) 50%  ', page: 0 })
    expect(calls).toContainEqual(['ilike', ['title', '%usb-c (2m) 50\\%%']])
  })

  it('filters by tag', async () => {
    const { client, calls } = fakeClient({ data: [], error: null })
    await fetchDeals(client, { tag: 'lego', page: 0 })
    expect(calls).toContainEqual(['contains', ['hashtags', ['lego']]])
  })

  it('rejects on error', async () => {
    const { client } = fakeClient({ data: null, error: { message: 'boom' } })
    await expect(fetchDeals(client, { page: 0 })).rejects.toThrow('boom')
  })

  it('maps the v3 columns and defaults them when absent', async () => {
    const { client } = fakeClient({
      data: [{ ...row(1), discount_pct: null, previous_min_price: null, is_lowest: null }],
      error: null,
    })
    const { deals } = await fetchDeals(client, { page: 0 })
    expect(deals[0]).toMatchObject({ discountPct: null, previousMinPrice: null, isLowest: false })
  })

  it('maps price_before_coupon, false when absent', async () => {
    const { client } = fakeClient({
      data: [{ ...row(1), price_before_coupon: true }, row(2), { ...row(3), price_before_coupon: null }].map((r) => ({ ...r, store: 'aliexpress' })),
      error: null,
    })
    const { deals } = await fetchDeals(client, { page: 0 })
    expect(deals.map((d) => d.priceBeforeCoupon)).toEqual([true, false, false])
  })

  it('orders by discount for sort=descuento', async () => {
    const { client, calls } = fakeClient({ data: [], error: null })
    await fetchDeals(client, { page: 0, sort: 'descuento' })
    expect(calls).toContainEqual(['order', ['discount_pct', { ascending: false, nullsFirst: false }]])
    expect(calls).toContainEqual(['order', ['published_at', { ascending: false }]])
  })

  it('filters is_lowest for sort=minimo', async () => {
    const { client, calls } = fakeClient({ data: [], error: null })
    await fetchDeals(client, { page: 0, sort: 'minimo' })
    expect(calls).toContainEqual(['eq', ['is_lowest', true]])
  })
})

describe('parseDealSort', () => {
  it('falls back to recientes', () => {
    expect(parseDealSort('xyz')).toBe('recientes')
    expect(parseDealSort(undefined)).toBe('recientes')
    expect(parseDealSort(null)).toBe('recientes')
    expect(parseDealSort('minimo')).toBe('minimo')
    expect(parseDealSort('descuento')).toBe('descuento')
  })
})

describe('fetchHashtags', () => {
  it('returns top tags ordered by count', async () => {
    const { client, calls } = fakeClient({ data: [{ tag: 'lego', count: '5' }], error: null })
    expect(await fetchHashtags(client)).toEqual([{ tag: 'lego', count: 5 }])
    expect(calls).toEqual([
      ['from', ['web_hashtags']],
      ['select', ['tag, count']],
      ['order', ['count', { ascending: false }]],
      ['limit', [12]],
    ])
  })
})

describe('fetchLatestDeal', () => {
  it('returns the newest deal or null', async () => {
    const { client, calls } = fakeClient({ data: [row(7)], error: null })
    expect((await fetchLatestDeal(client))?.publicationId).toBe(7)
    expect(calls).toContainEqual(['limit', [1]])
    const empty = fakeClient({ data: [], error: null })
    expect(await fetchLatestDeal(empty.client)).toBeNull()
  })
})

describe('fetchDealByProduct ids', () => {
  it.each([
    ['amazon', 'b000000001', 'B000000001'],
    ['pccomponentes', 'ninja-af300-freidora-de-aire', 'ninja-af300-freidora-de-aire'],
    ['aliexpress', '1005006123456789', '1005006123456789'],
  ])('%s: %s -> %s', async (store, id, expected) => {
    const { client, calls } = fakeClient({ data: [], error: null })
    await fetchDealByProduct(client, store, id)
    expect(calls).toContainEqual(['eq', ['asin', expected]])
  })
})

describe('fetchDealByProduct', () => {
  it('queries by store and uppercase asin', async () => {
    const { client, calls } = fakeClient({ data: [row(3)], error: null })
    expect((await fetchDealByProduct(client, 'amazon', 'b0bpzvjjqj'))?.publicationId).toBe(3)
    expect(calls).toContainEqual(['from', ['web_deal_pages']])
    expect(calls).toContainEqual(['eq', ['store', 'amazon']])
    expect(calls).toContainEqual(['eq', ['asin', 'B0BPZVJJQJ']])
  })
  it('returns null when missing', async () => {
    const { client } = fakeClient({ data: [], error: null })
    expect(await fetchDealByProduct(client, 'amazon', 'b0bpzvjjqj')).toBeNull()
  })
})

describe('fetchRelatedDeals', () => {
  const deal = { ...toDealLike(), hashtags: ['lego', 'otro'] }
  function toDealLike() {
    return {
      publicationId: 5, publishedAt: '', price: 1, previousPrice: null, coupon: null, hashtags: [] as string[],
      affiliateUrl: '', title: 't', imageUrl: null, asin: 'B000000000', country: 'ES', store: 'amazon', productId: 5, discountPct: null, previousMinPrice: null, isLowest: false, priceBeforeCoupon: false, status: 'active' as const, endedAt: null,
    }
  }
  it('filters by the deal category (assigned or hashtag) and excludes itself', async () => {
    const { client, calls } = fakeClient({ data: [row(1), row(2)], error: null })
    const out = await fetchRelatedDeals(client, { ...deal, hashtags: ['blackfriday', 'hogar'] }, 10)
    expect(out).toHaveLength(2)
    expect(calls).toContainEqual(['or', ['category.eq.hogar,hashtags.cs.{hogar}']])
    expect(calls).toContainEqual(['neq', ['publication_id', 5]])
    expect(calls).toContainEqual(['limit', [10]])
  })
  it('uses the assigned category over the hashtags', async () => {
    const { client, calls } = fakeClient({ data: [row(1)], error: null })
    await fetchRelatedDeals(client, { ...deal, hashtags: ['aliexpress'], category: 'tecnologia' })
    expect(calls).toContainEqual(['or', ['category.eq.tecnologia,hashtags.cs.{tecnologia}']])
  })
  it('without a category (store or promo hashtags only) lists the latest deals', async () => {
    const { client, calls } = fakeClient({ data: [row(1)], error: null })
    await fetchRelatedDeals(client, { ...deal, hashtags: ['aliexpress', 'blackfriday'] })
    expect(calls.find((c) => c[0] === 'or')).toBeUndefined()
  })
  it('falls back to latest deals without hashtags', async () => {
    const { client, calls } = fakeClient({ data: [row(1)], error: null })
    await fetchRelatedDeals(client, { ...deal, hashtags: [] })
    expect(calls.find((c) => c[0] === 'contains')).toBeUndefined()
    expect(calls).toContainEqual(['neq', ['publication_id', 5]])
  })
  it('puts deals of the same type of product first, then fills up with the category, without repeats', async () => {
    let n = 0
    const results = [
      [{ ...row(1), store: 'aliexpress' }, { ...row(2), store: 'aliexpress' }],
      [{ ...row(2), store: 'aliexpress' }, { ...row(3), store: 'aliexpress' }, { ...row(4), store: 'aliexpress' }],
    ]
    const { client, calls } = fakeClient({ data: [], error: null })
    const builder = (client.from as unknown as () => Record<string, unknown>)()
    builder.then = (resolve: (r: Result) => unknown) => Promise.resolve({ data: results[n++], error: null }).then(resolve)
    const out = await fetchRelatedDeals(client, { ...deal, hashtags: ['hogar'], productType: 'freidora de aire' }, 3)
    expect(calls).toContainEqual(['eq', ['product_type', 'freidora de aire']])
    expect(calls).toContainEqual(['neq', ['product_id', 5]])
    expect(out.map((d) => d.productId)).toEqual([1, 2, 3])
  })
  it('does not ask for the type of a product that has none, and survives a failure of that query', async () => {
    const plain = fakeClient({ data: [row(1)], error: null })
    await fetchRelatedDeals(plain.client, { ...deal, hashtags: ['hogar'] })
    expect(plain.calls.find((c) => c[0] === 'eq' && c[1][0] === 'product_type')).toBeUndefined()
    let n = 0
    const results: Result[] = [{ data: null, error: { message: 'column product_type does not exist' } }, { data: [row(7)], error: null }]
    const { client } = fakeClient({ data: [], error: null })
    const builder = (client.from as unknown as () => Record<string, unknown>)()
    builder.then = (resolve: (r: Result) => unknown) => Promise.resolve(results[n++]).then(resolve)
    const out = await fetchRelatedDeals(client, { ...deal, hashtags: ['hogar'], productType: 'freidora de aire' })
    expect(out.map((d) => d.publicationId)).toEqual([7])
  })
  it('falls back to latest when the category has no other deals', async () => {
    let n = 0
    const results = [[], [row(9)]]
    const { client } = fakeClient({ data: [], error: null })
    const builder = (client.from as unknown as () => Record<string, unknown>)()
    builder.then = (resolve: (r: Result) => unknown) =>
      Promise.resolve({ data: results[n++], error: null }).then(resolve)
    const out = await fetchRelatedDeals(client, { ...deal, hashtags: ['hogar'] })
    expect(out.map((d) => d.publicationId)).toEqual([9])
  })
})

describe('fetchAllDealRefs', () => {
  it('paginates by 1000 until a short page', async () => {
    const ranges: unknown[] = []
    const pages = [
      Array.from({ length: 1000 }, (_, i) => ({ ...row(i), description: 'Texto.' })),
      [{ ...row(1000), description: 'Texto.' }],
    ]
    let n = 0
    const builder: Record<string, unknown> = {}
    for (const name of ['select', 'order', 'or']) builder[name] = () => builder
    builder.range = (...a: unknown[]) => {
      ranges.push(a)
      return Promise.resolve({ data: pages[n++], error: null })
    }
    const client = { from: () => builder } as unknown as SupabaseClient
    const refs = await fetchAllDealRefs(client, NOW)
    expect(ranges).toEqual([[0, 999], [1000, 1999]])
    expect(refs).toHaveLength(1001)
    expect(refs[0]).toEqual({ store: 'amazon', asin: 'B000000000', title: 'Item 0', slug: null, publishedAt: '2026-11-04T10:00:00Z', status: 'active', endedAt: null, priceHidden: true })
  })
  it('leaves out thin pages: no price to show (Amazon without an API reading) and no description', async () => {
    const { client } = fakeClient({
      data: [
        { ...row(1), store: 'amazon', asin: 'B1', description: null },
        { ...row(2), store: 'amazon', asin: 'B2', description: 'Un texto.' },
        { ...row(3), store: 'aliexpress', asin: 'A3', description: null, price: '9.99' },
        { ...row(4), store: 'aliexpress', asin: 'A4', description: null, price: null },
      ],
      error: null,
    })
    const refs = await fetchAllDealRefs(client, NOW)
    expect(refs.map((r) => r.asin)).toEqual(['B2', 'A3'])
    expect(refs.map((r) => r.priceHidden)).toEqual([true, undefined])
  })
  it('reads web_deal_pages keeping active and recently ended deals', async () => {
    const { client, calls } = fakeClient({ data: [{ ...row(1), description: 'Texto.', status: 'ended', ended_at: '2026-11-20T00:00:00Z' }], error: null })
    const refs = await fetchAllDealRefs(client, NOW)
    expect(calls).toContainEqual(['from', ['web_deal_pages']])
    expect(calls).toContainEqual(['or', [`status.eq.active,ended_at.gt.${new Date(NOW.getTime() - 7 * 86400000).toISOString()}`]])
    expect(refs[0]).toMatchObject({ status: 'ended', endedAt: '2026-11-20T00:00:00Z' })
  })
})

describe('fetchHashtagCounts', () => {
  it('returns all tags', async () => {
    const { client } = fakeClient({ data: [{ tag: 'lego', count: '5' }], error: null })
    expect(await fetchHashtagCounts(client)).toEqual([{ tag: 'lego', count: 5 }])
  })
})

describe('fetchHashtagCount', () => {
  it('reads one tag count', async () => {
    const { client, calls } = fakeClient({ data: [{ tag: 'niños', count: '4' }], error: null })
    expect(await fetchHashtagCount(client, 'niños')).toBe(4)
    expect(calls).toEqual([
      ['from', ['web_hashtags']],
      ['select', ['count']],
      ['eq', ['tag', 'niños']],
      ['limit', [1]],
    ])
  })

  it('returns null for an unknown tag and rejects on error', async () => {
    expect(await fetchHashtagCount(fakeClient({ data: [], error: null }).client, 'x')).toBeNull()
    await expect(
      fetchHashtagCount(fakeClient({ data: null, error: { message: 'boom' } }).client, 'x'),
    ).rejects.toThrow('boom')
  })
})

const NOW = new Date('2026-11-24T12:00:00Z')

describe('isDealIndexable', () => {
  const ended = (ms: number) => ({ status: 'ended' as const, endedAt: new Date(NOW.getTime() - ms).toISOString() })
  const DAY = 86400000
  it('is true for active deals', () => {
    expect(isDealIndexable({ status: 'active', endedAt: null }, NOW)).toBe(true)
  })
  it('is true when ended 6 days ago and exactly 7 days ago', () => {
    expect(isDealIndexable(ended(6 * DAY), NOW)).toBe(true)
    expect(isDealIndexable(ended(7 * DAY), NOW)).toBe(true)
  })
  it('is false when ended 7 days and one second ago', () => {
    expect(isDealIndexable(ended(7 * DAY + 1000), NOW)).toBe(false)
  })
  it('is false for a thin page: price hidden and no description', () => {
    expect(isDealIndexable({ status: 'active', endedAt: null, priceHidden: true, description: null }, NOW)).toBe(false)
    expect(isDealIndexable({ status: 'active', endedAt: null, priceHidden: true, description: '  ' }, NOW)).toBe(false)
  })
  it('is true with the price hidden but a description, or with a price and no description', () => {
    expect(isDealIndexable({ status: 'active', endedAt: null, priceHidden: true, description: 'Texto.' }, NOW)).toBe(true)
    expect(isDealIndexable({ status: 'active', endedAt: null, priceHidden: false, description: null }, NOW)).toBe(true)
  })
  it('is false when ended without a date', () => {
    expect(isDealIndexable({ status: 'ended', endedAt: null }, NOW)).toBe(false)
  })
})

describe('toDeal status', () => {
  it('defaults to active/null without the columns and maps ended rows', async () => {
    const a = fakeClient({ data: [row(1)], error: null })
    expect(await fetchDealByProduct(a.client, 'amazon', 'x')).toMatchObject({ status: 'active', endedAt: null })
    const b = fakeClient({ data: [{ ...row(1), status: 'ended', ended_at: '2026-11-01T00:00:00Z' }], error: null })
    expect(await fetchDealByProduct(b.client, 'amazon', 'x')).toMatchObject({ status: 'ended', endedAt: '2026-11-01T00:00:00Z' })
  })
})
