import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { fetchDealByProduct } from '../../../../lib/deals'
import { fetchGuidesByCategory, fetchGuidesByProduct } from '../../../../lib/guides-data'
import { fetchPriceHistory } from '../../../../lib/price-history'
import type { Deal } from '../../../../lib/types'
import { productPath } from '../../../../lib/urls'
import nextConfig from '../../../../../next.config'
import * as pageModule from './page'
import ProductPage, { generateMetadata } from './page'

const deal: Deal = {
  publicationId: 1, status: 'active', endedAt: null,
  publishedAt: '2026-11-04T11:19:00Z',
  price: 13.9,
  previousPrice: 22.9,
  coupon: null,
  hashtags: ['hogar'],
  affiliateUrl: 'https://www.amazon.es/dp/B0ABCDEF12?tag=x-21',
  title: 'Cecotec Accesorios Freidora de aire',
  imageUrl: null,
  asin: 'B0ABCDEF12',
  country: 'es',
  store: 'amazon',
  productId: 7,
  discountPct: null,
  previousMinPrice: null,
  isLowest: false,
  priceBeforeCoupon: false,
}

vi.mock('../../../../lib/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('../../../../lib/deals', () => ({
  isDealIndexable: () => true,
  fetchDealByProduct: vi.fn(async () => deal),
  fetchRelatedDeals: vi.fn(async () => {
    throw new Error('supabase down')
  }),
}))

vi.mock('../../../../lib/guides-data', () => ({
  fetchGuidesByProduct: vi.fn(async () => [{ slug: 'mejores-freidoras', title: 'Mejores freidoras' }]),
  fetchGuidesByCategory: vi.fn(async () => []),
}))
vi.mock('../../../../lib/price-history', async (orig) => ({
  ...(await orig<typeof import('../../../../lib/price-history')>()),
  fetchPriceHistory: vi.fn(async () => [{ publishedAt: '2026-11-04T11:19:00Z', price: null }]),
}))

describe('ProductPage', () => {
  it('shows the price history and asks for the category guides; both are optional', async () => {
    const slug = productPath(deal).split('/').pop()!
    vi.mocked(fetchGuidesByProduct).mockImplementationOnce(async () => [])
    const { unmount } = render(await ProductPage({ params: Promise.resolve({ store: 'amazon', slug }) }))
    expect(fetchPriceHistory).toHaveBeenLastCalledWith({}, 7, 'es', 'amazon')
    expect(fetchGuidesByCategory).toHaveBeenLastCalledWith({}, 'Hogar', 3)
    expect(screen.getByRole('heading', { name: 'Historial de precio en PatoBarato' })).toBeInTheDocument()
    unmount()
    vi.mocked(fetchPriceHistory).mockImplementationOnce(async () => {
      throw new Error('down')
    })
    vi.mocked(fetchGuidesByCategory).mockImplementationOnce(async () => {
      throw new Error('down')
    })
    vi.mocked(fetchGuidesByProduct).mockImplementationOnce(async () => [])
    render(await ProductPage({ params: Promise.resolve({ store: 'amazon', slug }) }))
    expect(screen.getByRole('heading', { level: 1, name: deal.title })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Historial de precio en PatoBarato' })).toBeNull()
  })

  it('links the guides featuring the product, and renders without them when the query fails', async () => {
    const slug = productPath(deal).split('/').pop()!
    const { unmount } = render(await ProductPage({ params: Promise.resolve({ store: 'amazon', slug }) }))
    expect(fetchGuidesByProduct).toHaveBeenLastCalledWith({}, 7)
    expect(screen.getByRole('link', { name: 'Mejores freidoras' })).toHaveAttribute('href', '/guias/mejores-freidoras')
    unmount()
    vi.mocked(fetchGuidesByProduct).mockImplementationOnce(async () => {
      throw new Error('down')
    })
    render(await ProductPage({ params: Promise.resolve({ store: 'amazon', slug }) }))
    expect(screen.getByRole('heading', { level: 1, name: deal.title })).toBeInTheDocument()
    expect(screen.queryByText(/Esta oferta aparece en la guía/)).toBeNull()
  })

  it('still renders the product when the related deals fail to load', async () => {
    const slug = productPath(deal).split('/').pop()!
    const page = await ProductPage({ params: Promise.resolve({ store: 'amazon', slug }) })
    render(page)
    expect(screen.getByRole('heading', { level: 1, name: deal.title })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /Más chollos/ })).not.toBeInTheDocument()
  })

  it('resolves a store without slug on its id and never redirects', async () => {
    const pc: Deal = { ...deal, store: 'pccomponentes', asin: 'ninja-af300', affiliateUrl: 'https://www.pccomponentes.com/x' }
    vi.mocked(fetchDealByProduct).mockResolvedValueOnce(pc)
    // The param differs from productPath(deal) (case), so a missing hasSlug guard would redirect.
    const page = await ProductPage({ params: Promise.resolve({ store: 'pccomponentes', slug: 'Ninja-AF300' }) })
    render(page)
    expect(fetchDealByProduct).toHaveBeenLastCalledWith({}, 'pccomponentes', 'Ninja-AF300')
    expect(screen.getByRole('link', { name: 'Ir a PcComponentes' })).toHaveAttribute('href', pc.affiliateUrl)
  })

  it('redirects 308 to the canonical URL when the AliExpress slug differs', async () => {
    const ali: Deal = { ...deal, store: 'aliexpress', asin: '1005006123456789', title: 'Auriculares Bluetooth' }
    vi.mocked(fetchDealByProduct).mockResolvedValueOnce(ali)
    const error = await ProductPage({
      params: Promise.resolve({ store: 'aliexpress', slug: 'x-1005006123456789' }),
    }).catch((e: unknown) => e)
    expect((error as { digest?: string }).digest).toBe(`NEXT_REDIRECT;replace;${productPath(ali)};308;`)
  })

  it('throws notFound for an Amazon param whose id is not 10 characters', async () => {
    const error = await ProductPage({ params: Promise.resolve({ store: 'amazon', slug: 'algo-b0abc' }) }).catch(
      (e: unknown) => e,
    )
    expect((error as { digest?: string }).digest).toMatch(/NEXT_HTTP_ERROR_FALLBACK;404/)
  })

  it('renders an ended deal without calling notFound', async () => {
    const ended: Deal = { ...deal, status: 'ended', endedAt: '2026-11-23T10:00:00Z' }
    vi.mocked(fetchDealByProduct).mockResolvedValueOnce(ended)
    const slug = productPath(ended).split('/').pop()!
    render(await ProductPage({ params: Promise.resolve({ store: 'amazon', slug }) }))
    expect(screen.getByRole('heading', { level: 1, name: ended.title })).toBeInTheDocument()
  })

  it('pads the bottom for the fixed buy bar only on an active deal', async () => {
    const slug = productPath(deal).split('/').pop()!
    const active = render(await ProductPage({ params: Promise.resolve({ store: 'amazon', slug }) }))
    expect(active.container.firstElementChild).toHaveClass('pb-24', 'md:pb-0')
    active.unmount()

    vi.mocked(fetchDealByProduct).mockResolvedValueOnce({ ...deal, status: 'ended', endedAt: '2026-11-23T10:00:00Z' })
    const ended = render(await ProductPage({ params: Promise.resolve({ store: 'amazon', slug }) }))
    expect(ended.container.firstElementChild).not.toHaveClass('pb-24')
    expect(ended.container.firstElementChild).not.toHaveClass('md:pb-0')
  })

  it('throws notFound when the deal does not exist', async () => {
    vi.mocked(fetchDealByProduct).mockResolvedValueOnce(null)
    const error = await ProductPage({
      params: Promise.resolve({ store: 'amazon', slug: 'algo-b0abcdef12' }),
    }).catch((e: unknown) => e)
    expect((error as { digest?: string }).digest).toMatch(/NEXT_HTTP_ERROR_FALLBACK;404/)
  })
})


describe('deal page caching (no ISR writes)', () => {
  it('renders dynamically, without ISR revalidation or prerendered params', () => {
    expect(pageModule.dynamic).toBe('force-dynamic')
    expect(pageModule).not.toHaveProperty('revalidate')
    expect(pageModule).not.toHaveProperty('generateStaticParams')
  })

  it('lets the Vercel CDN cache each deal page for 10 minutes', async () => {
    const rules = await nextConfig.headers!()
    const rule = rules.find((r) => r.source === '/oferta/:store/:slug')
    expect(rule?.headers).toEqual([{ key: 'Vercel-CDN-Cache-Control', value: 'max-age=600, stale-while-revalidate=3600' }])
  })
})


describe('?preview (links from Telegram)', () => {
  it('renders only the picture, the name, the store button and a link to the full page', async () => {
    vi.mocked(fetchDealByProduct).mockResolvedValue(deal)
    const slug = productPath(deal).split('/').pop()!
    const { container } = render(
      await ProductPage({ params: Promise.resolve({ store: 'amazon', slug }), searchParams: Promise.resolve({ preview: '' }) }),
    )
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(deal.title)
    expect(screen.getByRole('link', { name: /Ir a Amazon/ })).toHaveAttribute('href', `${deal.affiliateUrl}&ascsubtag=pb-cecotec-accesorios-freidora-de-aire`)
    expect(screen.getByRole('link', { name: 'Ver la ficha completa' })).toHaveAttribute('href', productPath(deal))
    expect(container.querySelector('header')).toBeNull()
    expect(screen.queryByText(/Más chollos|Publicado/)).toBeNull()
  })

  it('is not indexed', async () => {
    vi.mocked(fetchDealByProduct).mockResolvedValue(deal)
    const slug = productPath(deal).split('/').pop()!
    const meta = await generateMetadata({ params: Promise.resolve({ store: 'amazon', slug }), searchParams: Promise.resolve({ preview: '' }) })
    expect(meta.robots).toEqual({ index: false, follow: true })
  })

  it('a wrong slug redirects keeping ?preview', async () => {
    vi.mocked(fetchDealByProduct).mockResolvedValue(deal)
    const error = await ProductPage({
      params: Promise.resolve({ store: 'amazon', slug: `otro-titulo-${deal.asin.toLowerCase()}` }),
      searchParams: Promise.resolve({ preview: '' }),
    }).catch((e: unknown) => e)
    expect(String((error as { digest?: string }).digest)).toContain(`${productPath(deal)}?preview`)
  })

  it('marks up the breadcrumbs as Inicio › category › product', async () => {
    const slug = productPath(deal).split('/').pop()!
    const { container } = render(await ProductPage({ params: Promise.resolve({ store: 'amazon', slug }) }))
    const lds = [...container.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.innerHTML))
    const crumbs = lds.find((l) => l['@type'] === 'BreadcrumbList')
    expect(crumbs.itemListElement.map((i: { name: string }) => i.name)).toEqual(['Inicio', 'Hogar', deal.title])
  })
})
