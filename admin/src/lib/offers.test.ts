import { describe, expect, it } from 'vitest'
import { parseMoney } from './money'
import { deleteDrafts, getOffer, listOffers, recentTelegramPublication, saveOffer, setOfferStatus } from './offers'

type Call = { table: string; ops: [string, unknown[]][] }

/** Chainable PostgREST mock: records every call and resolves to `respond(call)`. */
function mockClient(respond: (call: Call) => { data?: unknown; error?: { message: string } | null } = () => ({ data: null })) {
  const calls: Call[] = []
  const client = {
    from(table: string) {
      const call: Call = { table, ops: [] }
      calls.push(call)
      const chain: Record<string, unknown> = new Proxy(
        {},
        {
          get(_t, prop: string) {
            if (prop === 'then') {
              const res = { error: null, ...respond(call) }
              return (resolve: (v: unknown) => void) => resolve(res)
            }
            return (...args: unknown[]) => {
              call.ops.push([prop, args])
              return chain
            }
          },
        },
      )
      return chain
    },
  }
  return { client: client as never, calls }
}

const op = (call: Call, name: string) => call.ops.find(([n]) => n === name)?.[1]

describe('saveOffer', () => {
  const patch = { title: 'T', price: 1, previousPrice: null, coupon: null, priceBeforeCoupon: false, hashtags: [] }
  const productUpdate = async (text: { description: string | null; category: string | null; shortTitle: string | null }) => {
    const { client, calls } = mockClient((c) =>
      c.ops.some(([n]) => n === 'select') ? { data: { offer_id: 7, product_id: 9 } } : { data: null },
    )
    await saveOffer(client, 5, { ...patch, text })
    return op(calls.find((c) => c.table === 'products' && op(c, 'update'))!, 'update')?.[0]
  }

  it('a hand-written description is marked manual so the bot never rewrites it', async () => {
    expect(await productUpdate({ description: '  Texto nuevo. ', category: 'hogar', shortTitle: ' Corto ' })).toEqual({
      title: 'T',
      description: 'Texto nuevo.',
      category: 'hogar',
      short_title: 'Corto',
      description_manual: true,
    })
  })

  it('an emptied description goes back to the bot queue', async () => {
    expect(await productUpdate({ description: '  ', category: null, shortTitle: '' })).toEqual({
      title: 'T',
      description: null,
      category: null,
      short_title: null,
      description_manual: false,
      enrich_attempts: 0,
      enriched_at: null,
    })
  })

  it('saveOffer writes the three tables', async () => {
    const { client, calls } = mockClient((c) =>
      c.ops.some(([n]) => n === 'select') ? { data: { offer_id: 7, product_id: 9 } } : { data: null },
    )
    await saveOffer(client, 5, {
      title: 'Nuevo título',
      price: 19.9,
      previousPrice: 30,
      coupon: 'AHORRA',
      priceBeforeCoupon: true,
      hashtags: ['tech'],
    })
    const writes = calls.filter((c) => op(c, 'update'))
    const products = writes.find((c) => c.table === 'products')!
    expect(op(products, 'update')).toEqual([{ title: 'Nuevo título' }])
    expect(op(products, 'eq')).toEqual(['id', 9])
    const pubs = writes.find((c) => c.table === 'publications')!
    expect(op(pubs, 'update')).toEqual([{ published_price: 19.9, price_before_coupon: true }])
    expect(op(pubs, 'eq')).toEqual(['id', 5])
    const offers = writes.find((c) => c.table === 'offers')!
    expect(op(offers, 'update')).toEqual([{ previous_price: 30, coupon: 'AHORRA', hashtags: ['tech'] }])
    expect(op(offers, 'eq')).toEqual(['id', 7])
  })

  it('throws the database error', async () => {
    const { client } = mockClient(() => ({ data: null, error: { message: 'rls' } }))
    await expect(
      saveOffer(client, 1, { title: 't', price: 1, previousPrice: null, coupon: null, priceBeforeCoupon: false, hashtags: [] }),
    ).rejects.toThrow('rls')
  })
})

describe('setOfferStatus', () => {
  it('sets ended_at when ended and clears it when reactivated', async () => {
    const a = mockClient()
    await setOfferStatus(a.client, 3, 'ended')
    const ended = (op(a.calls[0], 'update') as [Record<string, unknown>])[0]
    expect(ended.status).toBe('ended')
    expect(typeof ended.ended_at).toBe('string')
    const b = mockClient()
    await setOfferStatus(b.client, 3, 'active')
    expect(op(b.calls[0], 'update')).toEqual([{ status: 'active', ended_at: null }])
  })
})

describe('listOffers', () => {
  it('adds the end of the Amazon promotion from the bot readings, and survives without them', async () => {
    const ends = '2026-12-09T22:59:00Z'
    const offers = [
      { id: 1, status: 'active', channel: 'telegram', message_id: 10, published_price: '12.5', published_at: '2026-12-09T10:00:00Z', products: { title: 'Ratón', store: 'amazon', asin: 'B0AAAAAAA1' } },
      { id: 2, status: 'active', channel: 'telegram', message_id: 11, published_price: '9', published_at: '2026-12-09T10:00:00Z', products: { title: 'Cable', store: 'amazon', asin: 'B0AAAAAAA2' } },
      { id: 3, status: 'active', channel: 'telegram', message_id: 12, published_price: '5', published_at: '2026-12-09T10:00:00Z', products: { title: 'Funda', store: 'aliexpress', asin: 'B0AAAAAAA1' } },
    ]
    const { client, calls } = mockClient((c) =>
      c.table === 'amazon_api_items' ? { data: [{ asin: 'B0AAAAAAA1', deal_ends_at: ends, deal_access: 'ALL' }] } : { data: offers },
    )
    const rows = await listOffers(client, { filter: 'active' })
    expect(rows.map((r) => r.dealEndsAt)).toEqual([ends, null, null])
    const readings = calls.find((c) => c.table === 'amazon_api_items')!
    expect(op(readings, 'in')).toEqual(['asin', ['B0AAAAAAA1', 'B0AAAAAAA2']])
    // The table may not exist yet, or the query may fail: the list still loads.
    const broken = mockClient((c) => (c.table === 'amazon_api_items' ? { error: { message: 'permission denied' } } : { data: offers }))
    expect((await listOffers(broken.client, { filter: 'active' })).map((r) => r.dealEndsAt)).toEqual([null, null, null])
  })

  it('filters by status, newest first, limit 200, and maps rows', async () => {
    const { client, calls } = mockClient(() => ({
      data: [
        {
          id: 1,
          status: 'active',
          channel: 'telegram',
          message_id: 10,
          published_price: '12.5',
          published_at: '2026-11-01T10:00:00Z',
          products: { title: 'Ratón', store: 'amazon', image_url: 'https://i/x.jpg' },
        },
      ],
    }))
    const rows = await listOffers(client, { filter: 'active', q: '' })
    expect(op(calls[0], 'eq')).toEqual(['status', 'active'])
    expect(op(calls[0], 'order')).toEqual(['published_at', { ascending: false }])
    expect(op(calls[0], 'limit')).toEqual([200])
    expect(op(calls[0], 'ilike')).toBeUndefined()
    expect(rows[0]).toMatchObject({ id: 1, title: 'Ratón', price: 12.5, hasMessage: true, channel: 'telegram' })
  })

  it('searches the embedded product title with an inner join', async () => {
    const { client, calls } = mockClient(() => ({ data: [] }))
    await listOffers(client, { filter: 'draft', q: 'rat' })
    expect(op(calls[0], 'ilike')).toEqual(['products.title', '%rat%'])
    expect(String((op(calls[0], 'select') as string[])[0])).toContain('products!inner')
  })
})

describe('getOffer', () => {
  it('maps the joined row and finds the bot duplicate for drafts', async () => {
    const { client } = mockClient((c) => {
      if (c.ops.some(([n]) => n === 'single')) {
        return {
          data: {
            id: 4,
            offer_id: 2,
            product_id: 8,
            status: 'draft',
            channel: 'telegram',
            message_id: null,
            published_price: 10,
            price_before_coupon: false,
            affiliate_url: 'https://a/b',
            published_at: '2026-11-01T10:00:00Z',
            offers: { previous_price: 20, coupon: null, hashtags: ['x'] },
            products: { title: 'T', store: 'amazon', image_url: null },
          },
        }
      }
      return { data: [{ published_at: '2026-11-02T10:00:00Z' }] }
    })
    const d = await getOffer(client, 4)
    expect(d).toMatchObject({ id: 4, offerId: 2, productId: 8, previousPrice: 20, hashtags: ['x'], botPublishedAt: '2026-11-02T10:00:00Z' })
  })
})

describe('recentTelegramPublication', () => {
  it('queries active/ended telegram posts of the product within the window', async () => {
    const { client, calls } = mockClient(() => ({ data: [{ published_at: '2026-11-07T00:00:00Z' }] }))
    const r = await recentTelegramPublication(client, 8, 7)
    expect(r).toBe('2026-11-07T00:00:00Z')
    expect(calls[0].table).toBe('publications')
    expect(calls[0].ops).toContainEqual(['eq', ['product_id', 8]])
    expect(calls[0].ops).toContainEqual(['eq', ['channel', 'telegram']])
    expect(calls[0].ops).toContainEqual(['in', ['status', ['active', 'ended']]])
  })

  it('returns null when there is none', async () => {
    const { client } = mockClient(() => ({ data: [] }))
    expect(await recentTelegramPublication(client, 8)).toBeNull()
  })
})

describe('parseMoney', () => {
  it('accepts Spanish decimals', () => {
    expect(parseMoney('149,99')).toBe(149.99)
    expect(parseMoney('1.299,90 €')).toBe(1299.9)
    expect(parseMoney('20')).toBe(20)
    expect(parseMoney('12.5')).toBe(12.5)
    expect(parseMoney('')).toBeNull()
    expect(parseMoney('abc')).toBeNull()
  })
})

describe('deleteDrafts', () => {
  it('deletes only drafts and the offers no other publication uses', async () => {
    const { client, calls } = mockClient((c) => {
      if (c.table === 'publications' && op(c, 'select')?.[0] === 'id, offer_id')
        return { data: [{ id: 1, offer_id: 10 }, { id: 2, offer_id: 11 }] }
      if (c.table === 'publications' && op(c, 'select')?.[0] === 'offer_id') return { data: [{ offer_id: 11 }] }
      return { data: null }
    })
    expect(await deleteDrafts(client, [1, 2, 3])).toBe(2)
    const del = calls.find((c) => c.table === 'publications' && op(c, 'delete'))!
    expect(op(del, 'in')).toEqual(['id', [1, 2]])
    expect(op(del, 'eq')).toEqual(['status', 'draft'])
    const offers = calls.find((c) => c.table === 'offers')!
    expect(op(offers, 'in')).toEqual(['id', [10]])
  })

  it('does nothing when none of the ids is a draft', async () => {
    const { client, calls } = mockClient(() => ({ data: [] }))
    expect(await deleteDrafts(client, [4])).toBe(0)
    expect(calls.some((c) => op(c, 'delete'))).toBe(false)
  })

  it('throws the database error', async () => {
    const { client } = mockClient(() => ({ data: null, error: { message: 'denied' } }))
    await expect(deleteDrafts(client, [1])).rejects.toThrow('denied')
  })
})
