import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { fakeClient, type FakeResult } from '../test-utils/fakeClient'
import { fetchGuide, fetchGuides, fetchGuidesByCategory, fetchGuidesByProduct, fetchLatestGuides } from './guides-data'

/** Routes `from(table)` to a per-table fake so one client can answer several queries. */
function multiClient(results: Record<string, FakeResult>) {
  const fakes = Object.fromEntries(Object.entries(results).map(([t, r]) => [t, fakeClient(r)]))
  const client = {
    from: (table: string) => (fakes[table].client as unknown as { from: (t: string) => unknown }).from(table),
  } as unknown as SupabaseClient
  return { client, calls: (table: string) => fakes[table].calls }
}

const summaryRow = {
  slug: 'mejores-aspiradoras',
  title: 'Mejores aspiradoras',
  subtitle: 'Sub',
  category: 'hogar',
  author: 'Pato',
  reading_minutes: 7,
  published_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-05T00:00:00Z',
  intro_md: 'Intro',
  how_to_choose_md: 'Choose',
  faq: [{ q: 'Q1', a_md: 'A1' }],
  items: 2,
  prices_checked_at: '2026-11-06T10:00:00Z',
}

const base = {
  guide_slug: 'mejores-aspiradoras',
  summary_md: 'Sum',
  pros: ['p'],
  cons: ['c'],
  specs: [{ label: 'Potencia', value: '100 W' }],
  image_url: null,
  external_id: 'B0',
  note: null,
  product_id: 5,
  price: '99.5',
  previous_price: 120,
  currency: 'EUR',
  checked_at: '2026-11-06T10:00:00Z',
  price_error: false,
  previous_min_price: '95',
  coupon_code: null,
  coupon_title: null,
  coupon_expires_at: null,
  discount_amount: null,
  discount_pct: null,
  min_purchase: null,
  affiliate_url: null as string | null,
}
const itemRows = [
  { ...base, item_id: 1, position: 1, name: 'A', award: 'Mejor', store: 'amazon', url: 'u1', store_position: 1, affiliate_url: 'https://aff/u1' },
  {
    ...base,
    item_id: 1,
    position: 1,
    name: 'A',
    award: 'Mejor',
    store: 'pccomponentes',
    url: 'u2',
    store_position: 2,
    product_id: null,
    price: null,
    previous_price: null,
    previous_min_price: null,
    coupon_code: 'PATO6',
    coupon_title: '-6',
    coupon_expires_at: '2026-12-01T00:00:00Z',
    discount_amount: '6',
    discount_pct: null,
    min_purchase: '40',
  },
  {
    ...base,
    item_id: 2,
    position: 2,
    name: 'B',
    award: null,
    store: 'amazon',
    url: 'u3',
    store_position: 1,
    specs: '[{"label":"Peso","value":"2 kg"}]',
  },
]

describe('fetchLatestGuides', () => {
  it('reads the newest published guides up to the limit, or none', async () => {
    const { client, calls } = fakeClient({ data: [summaryRow], error: null })
    const guides = await fetchLatestGuides(client, 4)
    expect(calls).toEqual([
      ['from', ['web_guides']],
      ['select', ['*']],
      ['order', ['published_at', { ascending: false }]],
      ['limit', [4]],
    ])
    expect(guides.map((g) => g.slug)).toEqual(['mejores-aspiradoras'])
    const empty = fakeClient({ data: [], error: null })
    expect(await fetchLatestGuides(empty.client, 4)).toEqual([])
  })
})

describe('fetchGuidesByCategory', () => {
  it('reads the newest published guides of a category up to the limit', async () => {
    const { client, calls } = fakeClient({ data: [summaryRow], error: null })
    const guides = await fetchGuidesByCategory(client, 'Hogar', 3)
    expect(calls).toEqual([
      ['from', ['web_guides']],
      ['select', ['*']],
      ['eq', ['category', 'Hogar']],
      ['order', ['published_at', { ascending: false }]],
      ['limit', [3]],
    ])
    expect(guides.map((g) => g.slug)).toEqual(['mejores-aspiradoras'])
  })
})

describe('fetchGuides', () => {
  it('reads web_guides newest first and maps rows', async () => {
    const { client, calls } = fakeClient({ data: [summaryRow], error: null })
    const guides = await fetchGuides(client)
    expect(calls).toEqual([
      ['from', ['web_guides']],
      ['select', ['*']],
      ['order', ['published_at', { ascending: false }]],
    ])
    expect(guides).toEqual([
      {
        slug: 'mejores-aspiradoras',
        title: 'Mejores aspiradoras',
        subtitle: 'Sub',
        category: 'hogar',
        author: 'Pato',
        readingMinutes: 7,
        publishedAt: '2026-11-01T00:00:00Z',
        updatedAt: '2026-11-05T00:00:00Z',
        items: 2,
        pricesCheckedAt: '2026-11-06T10:00:00Z',
        kind: 'compra',
      },
    ])
  })
  it('rejects on error', async () => {
    const { client } = fakeClient({ data: null, error: { message: 'boom' } })
    await expect(fetchGuides(client)).rejects.toThrow('boom')
  })
})

describe('fetchGuide', () => {
  it('takes the item photo from AliExpress when the only other one is Amazon-hosted', async () => {
    const rows = [
      { ...base, item_id: 7, position: 1, name: 'A', award: null, store: 'amazon', url: 'u', store_position: 0, image_url: 'https://m.media-amazon.com/images/I/x.jpg' },
      { ...base, item_id: 7, position: 1, name: 'A', award: null, store: 'aliexpress', url: 'v', store_position: 1, image_url: 'https://ae-pic-a1.aliexpress-media.com/kf/y.jpg' },
    ]
    const m = multiClient({ web_guides: { data: [summaryRow], error: null }, web_guide_items: { data: rows, error: null } })
    const guide = await fetchGuide(m.client, 'mejores-aspiradoras')
    expect(guide!.items[0].imageUrl).toBe('https://ae-pic-a1.aliexpress-media.com/kf/y.jpg')
    expect(guide!.items[0].stores.map((st) => st.store)).toEqual(['amazon', 'aliexpress'])
  })

  it('Amazon offers show only the price and photo its API reported in the last 24 hours; other stores keep theirs', async () => {
    const m = multiClient({
      web_guides: { data: [summaryRow], error: null },
      web_guide_items: { data: itemRows, error: null },
    })
    const guide = await fetchGuide(m.client, 'mejores-aspiradoras')
    expect(guide!.items[0].stores[0]).toMatchObject({ store: 'amazon', price: null, previousPrice: null, previousMinPrice: null })
    expect(guide!.items[0].imageUrl).toBeNull()
    // Same rows with a fresh API reading: its price, reference price, time and photo.
    const checked = new Date(Date.now() - 3_600_000).toISOString()
    const api = { api_price: '89.00', api_previous_price: '110.00', api_image_url: 'https://m.media-amazon.com/images/I/api.jpg', api_checked_at: checked }
    const rows = itemRows.map((r) => (r.store === 'amazon' ? { ...r, ...api } : r))
    const shown = await fetchGuide(multiClient({ web_guides: { data: [summaryRow], error: null }, web_guide_items: { data: rows, error: null } }).client, 'mejores-aspiradoras')
    expect(shown!.items[0].stores[0]).toMatchObject({ store: 'amazon', price: 89, previousPrice: 110, previousMinPrice: null, checkedAt: checked })
    expect(shown!.items[0].imageUrl).toBe('https://m.media-amazon.com/images/I/api.jpg')
    expect(shown!.items[0].stores[1]).toEqual(guide!.items[0].stores[1])
    // A reading of more than 24 hours is as good as none.
    const old = rows.map((r) => (r.store === 'amazon' ? { ...r, api_checked_at: new Date(Date.now() - 25 * 3_600_000).toISOString() } : r))
    const stale = await fetchGuide(multiClient({ web_guides: { data: [summaryRow], error: null }, web_guide_items: { data: old, error: null } }).client, 'mejores-aspiradoras')
    expect(stale!.items[0].stores[0]).toMatchObject({ price: null, previousPrice: null })
    expect(stale!.items[0].imageUrl).toBeNull()
  })

  it('queries both views by slug and groups store rows into ordered items', async () => {
    const m = multiClient({
      web_guides: { data: [summaryRow], error: null },
      web_guide_items: { data: itemRows, error: null },
    })
    const guide = await fetchGuide(m.client, 'mejores-aspiradoras')
    expect(m.calls('web_guides')).toContainEqual(['eq', ['slug', 'mejores-aspiradoras']])
    expect(m.calls('web_guides')).toContainEqual(['limit', [1]])
    expect(m.calls('web_guide_items')).toContainEqual(['eq', ['guide_slug', 'mejores-aspiradoras']])
    expect(m.calls('web_guide_items').filter((c) => c[0] === 'order')).toEqual([
      ['order', ['position', { ascending: true }]],
      ['order', ['store_position', { ascending: true }]],
      ['order', ['store', { ascending: true }]],
    ])
    expect(guide).not.toBeNull()
    expect(guide!.introMd).toBe('Intro')
    expect(guide!.howToChooseMd).toBe('Choose')
    expect(guide!.faq).toEqual([{ q: 'Q1', aMd: 'A1' }])
    expect(guide!.items.map((i) => [i.id, i.name, i.stores.map((s) => s.store)])).toEqual([
      [1, 'A', ['amazon', 'pccomponentes']],
      [2, 'B', ['amazon']],
    ])
    const [a1, a2] = guide!.items[0].stores
    expect(a1).toMatchObject({ productId: 5, price: null, previousPrice: null, previousMinPrice: null, coupon: null, affiliateUrl: 'https://aff/u1' })
    expect(a2).toMatchObject({ productId: null, price: null, previousPrice: null, previousMinPrice: null, affiliateUrl: null })
    expect(a2.coupon).toEqual({
      code: 'PATO6',
      title: '-6',
      expiresAt: '2026-12-01T00:00:00Z',
      discountAmount: 6,
      discountPct: null,
      minPurchase: 40,
    })
    expect(guide!.items[0]).toMatchObject({ award: 'Mejor', pros: ['p'], cons: ['c'], imageUrl: null })
    expect(guide!.items[0].specs).toEqual([{ label: 'Potencia', value: '100 W' }])
    expect(guide!.items[1].specs).toEqual([{ label: 'Peso', value: '2 kg' }])
  })
  it('maps widget: neumaticos stays, anything else becomes null', async () => {
    const read = async (widget: unknown) => {
      const m = multiClient({
        web_guides: { data: [{ ...summaryRow, widget }], error: null },
        web_guide_items: { data: [], error: null },
      })
      return (await fetchGuide(m.client, 's'))!.widget
    }
    expect(await read('neumaticos')).toBe('neumaticos')
    expect(await read(null)).toBeNull()
    expect(await read(undefined)).toBeNull()
    expect(await read('otro')).toBeNull()
  })
  it('parses faq given as a JSON string', async () => {
    const m = multiClient({
      web_guides: { data: [{ ...summaryRow, faq: '[{"q":"x","a_md":"y"}]' }], error: null },
      web_guide_items: { data: [], error: null },
    })
    expect((await fetchGuide(m.client, 's'))!.faq).toEqual([{ q: 'x', aMd: 'y' }])
  })
  it('returns null when the guide does not exist', async () => {
    const m = multiClient({
      web_guides: { data: [], error: null },
      web_guide_items: { data: [], error: null },
    })
    expect(await fetchGuide(m.client, 'nope')).toBeNull()
  })
  it('treats a null price_error and null subtitle as false and null', async () => {
    const m = multiClient({
      web_guides: { data: [{ ...summaryRow, subtitle: null }], error: null },
      web_guide_items: { data: [{ ...itemRows[0], price_error: null }], error: null },
    })
    const guide = await fetchGuide(m.client, 's')
    expect(guide!.subtitle).toBeNull()
    expect(guide!.items[0].stores[0].priceError).toBe(false)
  })
  it('rejects when the guide query fails', async () => {
    const m = multiClient({
      web_guides: { data: null, error: { message: 'guide boom' } },
      web_guide_items: { data: [], error: null },
    })
    await expect(fetchGuide(m.client, 's')).rejects.toThrow('guide boom')
  })
  it('rejects when either query fails', async () => {
    const m = multiClient({
      web_guides: { data: [summaryRow], error: null },
      web_guide_items: { data: null, error: { message: 'items boom' } },
    })
    await expect(fetchGuide(m.client, 's')).rejects.toThrow('items boom')
  })
})

describe('fetchGuidesByProduct', () => {
  it('filters by product id and maps slug/title', async () => {
    const { client, calls } = fakeClient({
      data: [{ product_id: 5, guide_slug: 'g', guide_title: 'G' }],
      error: null,
    })
    expect(await fetchGuidesByProduct(client, 5)).toEqual([{ slug: 'g', title: 'G' }])
    expect(calls).toContainEqual(['from', ['web_guides_by_product']])
    expect(calls).toContainEqual(['eq', ['product_id', 5]])
  })
})

describe('launch guides', () => {
  it('reads the kind (compra by default) and each item release date and official price', async () => {
    const launchRows = [
      { ...base, item_id: 7, position: 1, name: 'X-T6', award: null, store: null, external_id: null, url: null, store_position: null, product_id: null, price: null, previous_price: null, previous_min_price: null, release_date: '2026-12-17', launch_price: '2099.00' },
      { ...base, item_id: 8, position: 2, name: 'X-T5', award: null, store: 'amazon', url: 'u', store_position: 0, release_date: null, launch_price: null },
    ]
    const guide = await fetchGuide(
      multiClient({ web_guides: { data: [{ ...summaryRow, kind: 'lanzamiento' }], error: null }, web_guide_items: { data: launchRows, error: null } }).client,
      'x',
    )
    expect(guide!.kind).toBe('lanzamiento')
    expect(guide!.items.map((i) => [i.name, i.releaseDate, i.launchPrice, i.stores.length])).toEqual([
      ['X-T6', '2026-12-17', 2099, 0],
      ['X-T5', null, null, 1],
    ])
    const plain = await fetchGuides(fakeClient({ data: [summaryRow, { ...summaryRow, kind: 'otro' }], error: null }).client)
    expect(plain.map((g) => g.kind)).toEqual(['compra', 'compra'])
  })
})

describe('items without stores', () => {
  it('only a launch guide new model is shown without a store; any other store-less item stays hidden', async () => {
    const rows = [
      { ...base, item_id: 7, position: 1, name: 'Nueva', award: null, store: null, external_id: null, url: null, store_position: null, release_date: '2026-12-17', launch_price: null },
      { ...base, item_id: 8, position: 2, name: 'A medio crear', award: null, store: null, external_id: null, url: null, store_position: null, release_date: null, launch_price: null },
      { ...base, item_id: 9, position: 3, name: 'Normal', award: null, store: 'amazon', url: 'u', store_position: 0, release_date: null, launch_price: null },
    ]
    const guide = await fetchGuide(multiClient({ web_guides: { data: [summaryRow], error: null }, web_guide_items: { data: rows, error: null } }).client, 'x')
    expect(guide!.items.map((i) => i.name)).toEqual(['Nueva', 'Normal'])
  })
})
