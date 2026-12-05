import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { PageFaq, PageIntro } from '../../../components/PageIntro'
import { RelatedGuides } from '../../../components/RelatedGuides'
import { StoreClient } from '../../../components/StoreClient'
import { MAX_STORE_COUPONS, fetchCoupons } from '../../../lib/coupons'
import { fetchCategories } from '../../../lib/categories-data'
import { toCardDeals } from '../../../lib/card-deal'
import { fetchDeals } from '../../../lib/deals'
import { fetchEvents } from '../../../lib/events-data'
import { fetchGuideSlugsByStore, fetchGuides } from '../../../lib/guides-data'
import { ANNOUNCE_WINDOW_DAYS, nextEvent } from '../../../lib/events'
import { defaultH1, fetchPageCopy } from '../../../lib/page-copy'
import { MIN_INDEXABLE_DEALS, breadcrumbJsonLd, jsonLdScript, listingMetadata } from '../../../lib/seo'
import { storeFromSlug, storeInfo } from '../../../lib/stores'
import { fetchStores } from '../../../lib/stores-data'
import { getSupabase } from '../../../lib/supabase'
import { optional } from '../../../lib/optional'

// Listings are regenerated at most every 60 s.
export const revalidate = 600

// Nothing is prerendered at build time; an empty list still enables on-demand ISR caching.
export function generateStaticParams() {
  return []
}

type Props = { params: Promise<{ store: string }> }

// Shared by generateMetadata and the page within one request. Null means 404 (unknown store).
// The deals are the primary read: a failure throws (Next keeps the last ISR version), never noindex.
// Stats, coupons, chips, copy and events are secondary and degrade on their own.
const loadStore = cache(async (slug: string) => {
  const store = storeFromSlug(slug)
  if (!store) return null
  const client = getSupabase()
  const [page, stores, coupons, tags, copyRead, events, guides, guideSlugs] = await Promise.all([
    fetchDeals(client, { page: 0, store }),
    optional('tienda', () => fetchStores(client)),
    optional('tienda', () => fetchCoupons(client, MAX_STORE_COUPONS, store)),
    optional('tienda', () => fetchCategories(client)),
    optional('tienda', () => fetchPageCopy(client, 'store', store)),
    optional('tienda', () => fetchEvents(client)),
    optional('tienda', () => fetchGuides(client)),
    optional('tienda', () => fetchGuideSlugsByStore(client, store)),
  ])
  // Newest guides with products of this store; nothing when either read failed.
  const related = guides && guideSlugs ? guides.filter((g) => guideSlugs.has(g.slug)).slice(0, 3) : []
  // Live count from `web_stores`; without its row (read failed, or no deals nor coupons) use the deals loaded.
  const live = stores?.find((s) => s.store === store)?.deals
  const deals = live ?? page.deals.length
  // The copy only states a count that is exact, and 0 is no value: its "{deals}" sentence is dropped.
  const shown = live ?? (page.hasMore ? null : page.deals.length)
  const values = { deals: shown !== null && shown > 0 ? shown : null }
  // A failed copy read (undefined) is not "no copy": the DB did not answer, so it never makes the page noindex.
  const copyFailed = copyRead === undefined
  return { store, page, stores: stores ?? [], coupons, tags: tags ?? [], deals, values, copy: copyRead ?? null, copyFailed, events, related }
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await loadStore((await params).store)
  if (!data) notFound()
  const { name, slug } = storeInfo(data.store)
  return listingMetadata({
    kind: 'store',
    slug: data.store,
    path: `/tiendas/${slug}`,
    copy: data.copy,
    values: data.values,
    // Thin only when the DB answered with fewer than 3 deals and no editorial copy (spec §6); a failed copy read keeps it indexable.
    indexable: data.copyFailed || data.copy !== null || data.deals >= MIN_INDEXABLE_DEALS,
    fallbackDescription: `Los últimos chollos y cupones de ${name} cazados por PatoBarato, con su precio, el precio anterior y el cupón si lo hay.`,
  })
}

export default async function StorePage({ params }: Props) {
  const data = await loadStore((await params).store)
  if (!data) notFound()
  const { slug, name } = storeInfo(data.store)
  const crumbs = breadcrumbJsonLd([
    { name: 'Inicio', path: '/' },
    { name: 'Tiendas', path: '/tiendas' },
    { name, path: `/tiendas/${slug}` },
  ])
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(crumbs)} />
      <StoreClient
        store={data.store}
        now={new Date().toISOString()}
        initialDeals={{ q: '', tag: null, store: data.store, sort: 'recientes', hasMore: data.page.hasMore, deals: toCardDeals(data.page.deals) }}
        initialTags={data.tags.map((h) => h.tag)}
        stores={data.stores}
        coupons={data.coupons}
        intro={
          <PageIntro
            h1={data.copy?.h1 ?? defaultH1('store', data.store)}
            copy={data.copy}
            values={data.values}
            nextEvent={data.events ? nextEvent(new Date(), data.events, ANNOUNCE_WINDOW_DAYS) : null}
          />
        }
        faq={
          <>
            <RelatedGuides guides={data.related} title={`Guías de compra con productos de ${name}`} />
            <PageFaq faq={data.copy?.faq} copy={data.copy} values={data.values} />
          </>
        }
      />
    </>
  )
}
