import { describe, expect, it } from 'vitest'
import { listAlertRequests, priceChangePct, productPageUrl, summarizeAlertRequests, type AlertRequest } from './alert-requests'

type Op = [string, unknown[]]

function mockClient(result: { data?: unknown; error?: { message: string } | null }) {
  const ops: Op[] = []
  let table = ''
  const chain: Record<string, unknown> = new Proxy(
    {},
    {
      get(_t, prop: string) {
        if (prop === 'then') return (resolve: (v: unknown) => void) => resolve({ error: null, ...result })
        return (...args: unknown[]) => {
          ops.push([prop, args])
          return chain
        }
      },
    },
  )
  const client = { from: (name: string) => ((table = name), chain) }
  return { client: client as never, ops, table: () => table }
}

const NOW = new Date('2026-12-10T12:00:00Z').getTime()

describe('productPageUrl', () => {
  it('builds the page of the web for Amazon and AliExpress products', () => {
    expect(productPageUrl('amazon', 'B0ABCDEF12', 'freidora')).toBe('https://www.patobarato.com/oferta/amazon/freidora-b0abcdef12')
    expect(productPageUrl('aliexpress', '1005', 'monitor')).toBe('https://www.patobarato.com/oferta/aliexpress/monitor-1005')
    expect(productPageUrl('amazon', 'B0ABCDEF12', null)).toBeNull()
    expect(productPageUrl('pccomponentes', 'x', 'y')).toBeNull()
  })
})

describe('listAlertRequests', () => {
  it('reads the last days from the admin view, newest first, and maps the rows', async () => {
    const m = mockClient({
      data: [
        { id: '2', created_at: '2026-12-10T10:00:00Z', price: '49.99', followed_at: '2026-12-10T10:01:00Z', usuario: 'ab12cd', store: 'amazon', asin: 'B0ABCDEF12', slug: 'freidora', title: 'COSORI Freidora de aire 5,5 L…', short_title: ' Cosori freidora 5,5 L ', url: 'https://www.amazon.es/dp/B0ABCDEF12', current_price: '39.99', current_price_at: '2026-12-10T11:00:00Z', notices: 2, last_notice_at: '2026-12-10T11:05:00Z', last_notice_price: '39.99' },
        { id: 1, created_at: '2026-12-09T10:00:00Z', price: null, followed_at: null, usuario: 'ab12cd', store: 'aliexpress', asin: '1005', slug: null, title: 'Monitor', short_title: null, url: null },
      ],
    })
    const rows = await listAlertRequests(m.client, 30, NOW)
    expect(m.table()).toBe('admin_alert_requests')
    expect(m.ops).toContainEqual(['gte', ['created_at', '2026-11-10T12:00:00.000Z']])
    expect(m.ops).toContainEqual(['order', ['created_at', { ascending: false }]])
    expect(rows).toEqual([
      { id: 2, createdAt: '2026-12-10T10:00:00Z', price: 49.99, currentPrice: 39.99, currentPriceAt: '2026-12-10T11:00:00Z', notices: 2, lastNoticeAt: '2026-12-10T11:05:00Z', lastNoticePrice: 39.99, followed: true, user: 'ab12cd', store: 'amazon', title: 'Cosori freidora 5,5 L', pageUrl: 'https://www.patobarato.com/oferta/amazon/freidora-b0abcdef12', storeUrl: 'https://www.amazon.es/dp/B0ABCDEF12' },
      { id: 1, createdAt: '2026-12-09T10:00:00Z', price: null, currentPrice: null, currentPriceAt: null, notices: 0, lastNoticeAt: null, lastNoticePrice: null, followed: false, user: 'ab12cd', store: 'aliexpress', title: 'Monitor', pageUrl: null, storeUrl: null },
    ])
  })

  it('throws the database error', async () => {
    await expect(listAlertRequests(mockClient({ error: { message: 'boom' } }).client)).rejects.toThrow('boom')
  })
})

describe('summarizeAlertRequests', () => {
  it('counts links, followed ones, people and products', () => {
    const row = (over: Partial<AlertRequest>): AlertRequest => ({
      id: 1, createdAt: '', price: 1, currentPrice: null, currentPriceAt: null, notices: 1, lastNoticeAt: null, lastNoticePrice: null, followed: false, user: 'a', store: 'amazon', title: 'T', pageUrl: 'p1', storeUrl: null, ...over,
    })
    expect(summarizeAlertRequests([row({}), row({ followed: true, user: 'b' }), row({ pageUrl: 'p2' })])).toEqual({
      total: 3, followed: 1, people: 2, products: 2, notices: 3,
    })
    expect(summarizeAlertRequests([])).toEqual({ total: 0, followed: 0, people: 0, products: 0, notices: 0 })
  })
})

describe('priceChangePct', () => {
  it('gives the change since the link was sent, or null when unknown or unchanged', () => {
    expect(priceChangePct(50, 40)).toBe(-20)
    expect(priceChangePct(50, 55)).toBe(10)
    expect(priceChangePct(50, 50)).toBeNull()
    expect(priceChangePct(null, 40)).toBeNull()
    expect(priceChangePct(50, null)).toBeNull()
  })
})
