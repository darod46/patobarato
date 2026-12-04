import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache } from 'react'
import { Footer } from '../../../../components/Footer'
import { Header } from '../../../../components/Header'
import { ProductPreview } from '../../../../components/ProductPreview'
import { ProductView } from '../../../../components/ProductView'
import { dealCategory } from '../../../../lib/category-art'
import { fetchDealByProduct, fetchRelatedDeals } from '../../../../lib/deals'
import { fetchGuidesByCategory, fetchGuidesByProduct } from '../../../../lib/guides-data'
import { fetchPriceHistory } from '../../../../lib/price-history'
import { breadcrumbJsonLd, jsonLdScript, productJsonLd, productMetadata, type BreadcrumbItem } from '../../../../lib/seo'
import { getSupabase } from '../../../../lib/supabase'
import { SITE_URL, dealParentCrumb, parseProductSlug, productPath } from '../../../../lib/urls'

// Rendered on every request, without ISR: there are thousands of deal pages and crawlers visit each one
// about once, so ISR wrote far more than it served (≈2.100 writes for 180 reads in 12 h) and used up
// Vercel's ISR write quota. The CDN still caches each response for a few minutes (Vercel-CDN-Cache-Control
// in next.config.ts), which costs no ISR writes.
export const dynamic = 'force-dynamic'

type Props = {
  params: Promise<{ store: string; slug: string }>
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

/** `?preview`: the short version for links opened from Telegram (picture, name, store button). */
async function isPreview(searchParams: Props['searchParams']): Promise<boolean> {
  return (await searchParams)?.preview !== undefined
}

// Shared by generateMetadata and the page within one request.
const loadDeal = cache(async (store: string, slug: string) => {
  const parsed = parseProductSlug(store, slug)
  if (!parsed) return null
  return fetchDealByProduct(getSupabase(), store, parsed.id)
})

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { store, slug } = await params
  const deal = await loadDeal(store, slug)
  if (!deal) notFound()
  const metadata = productMetadata(deal, new Date())
  // The short version is never indexed (its canonical is still the full page).
  return (await isPreview(searchParams)) ? { ...metadata, robots: { index: false, follow: true } } : metadata
}

export default async function ProductPage({ params, searchParams }: Props) {
  const { store, slug } = await params
  const deal = await loadDeal(store, slug)
  if (!deal) notFound()

  // Amazon/AliExpress carry a title slug: anything else (old title, uppercase ASIN) goes to the canonical URL.
  // Other stores use the id as the whole param, so there is nothing to redirect.
  const canonical = productPath(deal)
  const hasSlug = store === 'amazon' || store === 'aliexpress'
  const preview = await isPreview(searchParams)
  if (hasSlug && `/oferta/${store}/${slug}` !== canonical) permanentRedirect(preview ? `${canonical}?preview` : canonical)
  if (preview) return <ProductPreview deal={deal} fullPath={canonical} />

  // Related deals are optional: a failed query must not turn the product page into a 500.
  const related = await fetchRelatedDeals(getSupabase(), deal, 10).catch(() => [])
  // Guides featuring the product are optional too.
  const guides = await Promise.resolve()
    .then(() => fetchGuidesByProduct(getSupabase(), deal.productId))
    .catch(() => [])
  // The product's publication history and the newest guides of its category are optional as well.
  const history = await fetchPriceHistory(getSupabase(), deal.productId, deal.country, deal.store).catch(() => [])
  const category = dealCategory(deal)
  const categoryGuides =
    guides.length === 0 && category
      ? await fetchGuidesByCategory(getSupabase(), category.name, 3).catch(() => [])
      : []
  const now = new Date().toISOString()
  const productLd = productJsonLd(deal, SITE_URL + canonical)
  // Inicio › category (or store) › product: the same levels as the visible breadcrumbs.
  const crumbs: BreadcrumbItem[] = [{ name: 'Inicio', path: '/' }, dealParentCrumb(deal), { name: deal.title, path: canonical }]

  return (
    // Bottom padding on mobile keeps the footer clear of the fixed buy bar (active deals only).
    <div className={`min-h-screen bg-surface font-sans text-ink${deal.status === 'ended' ? '' : ' pb-24 md:pb-0'}`}>
      {productLd && <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(productLd)} />}
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(breadcrumbJsonLd(crumbs))} />
      <Header />
      <main className="mx-auto max-w-[1200px] px-4 pt-24 pb-12 md:px-8 md:pt-24 md:pb-16">
        <ProductView deal={deal} related={related} now={now} guides={guides} history={history} categoryGuides={categoryGuides} />
      </main>
      <Footer year={new Date(now).getUTCFullYear()} />
    </div>
  )
}
