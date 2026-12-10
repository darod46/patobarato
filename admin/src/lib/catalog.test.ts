import { describe, expect, it } from 'vitest'
import { listFeeds, searchCatalog } from './catalog'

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

describe('listFeeds', () => {
  it('reads the feeds of the admin view, keeps those with products and maps the rows', async () => {
    const m = mockClient({
      data: [
        { store: 'mibro', products: 50, last_run_at: '2026-12-10T13:00:00Z', last_error: null },
        { store: 'pccomponentes', products: 0, last_run_at: null, last_error: 'AwinFeedError: HTTP 404' },
      ],
    })
    expect(await listFeeds(m.client)).toEqual([{ store: 'mibro', products: 50, lastRunAt: '2026-12-10T13:00:00Z', lastError: null }])
    expect(m.table()).toBe('admin_catalog_feeds')
  })

  it('throws the database error', async () => {
    await expect(listFeeds(mockClient({ error: { message: 'boom' } }).client)).rejects.toThrow('boom')
  })
})

describe('searchCatalog', () => {
  const row = { id: '7', store: 'mibro', title: ' Mibro Watch GS Pro ', brand: 'Mibro', price: '89.99', sale_price: '59.99', discount_pct: 33, image_url: 'https://cdn/x.jpg', url: 'https://es.mibrofit.com/products/gs-pro', updated_at: '2026-12-10T13:00:00Z' }

  it('lists one store, biggest discount first, and maps the rows', async () => {
    const m = mockClient({ data: [row, { ...row, id: 8, sale_price: null, discount_pct: null, image_url: null, brand: null }] })
    const found = await searchCatalog(m.client, { store: 'mibro', query: '', onlySale: false })
    expect(found).toEqual([
      { id: 7, title: 'Mibro Watch GS Pro', brand: 'Mibro', price: 59.99, previousPrice: 89.99, discountPct: 33, imageUrl: 'https://cdn/x.jpg', url: 'https://es.mibrofit.com/products/gs-pro' },
      { id: 8, title: 'Mibro Watch GS Pro', brand: null, price: 89.99, previousPrice: null, discountPct: null, imageUrl: null, url: 'https://es.mibrofit.com/products/gs-pro' },
    ])
    expect(m.table()).toBe('admin_catalog_products')
    expect(m.ops).toContainEqual(['eq', ['store', 'mibro']])
    expect(m.ops).toContainEqual(['order', ['discount_pct', { ascending: false, nullsFirst: false }]])
    expect(m.ops).toContainEqual(['limit', [60]])
    expect(m.ops.some(([op]) => op === 'ilike' || op === 'not')).toBe(false)
  })

  it('filters by every word typed and by products on sale', async () => {
    const m = mockClient({ data: [] })
    await searchCatalog(m.client, { store: 'mibro', query: '  watch  gs%_,() ', onlySale: true })
    // Characters with a meaning in a LIKE pattern are dropped, never sent.
    expect(m.ops.filter(([op]) => op === 'ilike')).toEqual([
      ['ilike', ['title', '%watch%']],
      ['ilike', ['title', '%gs%']],
    ])
    expect(m.ops).toContainEqual(['not', ['sale_price', 'is', null]])
  })

  it('throws the database error', async () => {
    await expect(searchCatalog(mockClient({ error: { message: 'boom' } }).client, { store: 'x', query: '', onlySale: false })).rejects.toThrow('boom')
  })
})
