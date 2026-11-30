import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchCoupons } from '../../../lib/coupons'
import type { Coupon } from '../../../lib/types'
import StoreCouponsPage, { generateMetadata } from './page'

vi.mock('../../../lib/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('../../../lib/coupons', async (orig) => ({ ...(await orig<typeof import('../../../lib/coupons')>()), fetchCoupons: vi.fn() }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  usePathname: () => '/cupones/aliexpress',
  useRouter: () => ({ push: vi.fn() }),
}))

const coupon = (id: number, code: string, minPurchase: number): Coupon => ({
  id,
  store: 'aliexpress',
  code,
  title: `2 € en ${minPurchase} €`,
  conditions: null,
  url: 'https://s.click.aliexpress.com/e/x',
  startsAt: '2026-11-01T00:00:00Z',
  expiresAt: null,
  discountAmount: 2,
  discountPct: null,
  minPurchase,
  eventId: null,
})

const props = (store: string) => ({ params: Promise.resolve({ store }) })

beforeEach(() => {
  vi.mocked(fetchCoupons).mockReset()
})

describe('StoreCouponsPage', () => {
  it('lists the store coupons, the how-to and the FAQ with its structured data', async () => {
    vi.mocked(fetchCoupons).mockResolvedValue([coupon(1, 'BIG', 100), coupon(2, 'SMALL', 13)])
    const { container } = render(await StoreCouponsPage(props('aliexpress')))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/^Cupones AliExpress \w+ \d{4}$/)
    expect(screen.getByText(/Hay 2 códigos de descuento vigentes de AliExpress/)).toBeInTheDocument()
    const codes = [...container.querySelectorAll('code')].map((n) => n.textContent)
    expect(codes).toEqual(['SMALL', 'BIG'])
    expect(screen.getByRole('heading', { level: 2, name: 'Cómo usar un código de AliExpress' })).toBeInTheDocument()
    const ld = [...container.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.innerHTML)['@type'])
    expect(ld).toEqual(expect.arrayContaining(['BreadcrumbList', 'FAQPage']))
    expect(fetchCoupons).toHaveBeenCalledWith({}, 50, 'aliexpress')
  })

  it('has a month title and is indexable with coupons', async () => {
    vi.mocked(fetchCoupons).mockResolvedValue([coupon(1, 'A', 13)])
    const meta = await generateMetadata(props('aliexpress'))
    expect(String(meta.title)).toMatch(/^Cupones AliExpress \w+ \d{4}: códigos de descuento vigentes · PatoBarato$/)
    expect(meta.robots).toBeUndefined()
  })

  it('is noindex and honest without coupons', async () => {
    vi.mocked(fetchCoupons).mockResolvedValue([])
    expect((await generateMetadata(props('aliexpress'))).robots).toEqual({ index: false, follow: true })
    render(await StoreCouponsPage(props('aliexpress')))
    expect(screen.getByText(/no hay códigos de descuento vigentes de AliExpress/)).toBeInTheDocument()
  })

  it('is a 404 for an unknown store', async () => {
    await expect(StoreCouponsPage(props('nada'))).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
