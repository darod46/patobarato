import { ArrowRight } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { CouponCard } from '../../../components/CouponCard'
import { Footer } from '../../../components/Footer'
import { Header } from '../../../components/Header'
import { PageFaq } from '../../../components/PageIntro'
import { MAX_STORE_COUPONS, fetchCoupons, groupCoupons } from '../../../lib/coupons'
import { primary } from '../../../lib/primary'
import { OG_IMAGE, breadcrumbJsonLd, jsonLdScript, withHreflang } from '../../../lib/seo'
import {
  sortStoreCoupons,
  storeCouponsDescription,
  storeCouponsFaq,
  storeCouponsHeading,
  storeCouponsPath,
  storeCouponsSteps,
} from '../../../lib/store-coupons'
import { storeFromSlug, storeInfo } from '../../../lib/stores'
import { getSupabase } from '../../../lib/supabase'

// Same as /cupones: coupons come and go at any time; one small page, few ISR writes.
export const revalidate = 300

// Nothing is prerendered at build time; an empty list still enables on-demand ISR caching.
export function generateStaticParams() {
  return []
}

type Props = { params: Promise<{ store: string }> }

// Shared by generateMetadata and the page within one request. Null means 404 (unknown store).
// The coupons are the primary read: at runtime a failure throws (Next keeps the last ISR version).
const loadCoupons = cache(async (slug: string) => {
  const store = storeFromSlug(slug)
  if (!store) return null
  const found = await primary('cupones-tienda', () => fetchCoupons(getSupabase(), MAX_STORE_COUPONS, store))
  return { store, coupons: sortStoreCoupons(found ?? []) }
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await loadCoupons((await params).store)
  if (!data) notFound()
  const now = new Date()
  const path = storeCouponsPath(data.store)
  const title = `${storeCouponsHeading(data.store, now)}: códigos de descuento vigentes · PatoBarato`
  const description = storeCouponsDescription(data.store, data.coupons.length)
  return {
    title,
    description,
    alternates: withHreflang(path),
    openGraph: { type: 'website', siteName: 'PatoBarato', locale: 'es_ES', url: path, title, description, images: [OG_IMAGE] },
    twitter: { card: 'summary_large_image', title, description, images: [OG_IMAGE.url] },
    // Without coupons the page only says so: not worth indexing until there are some.
    ...(data.coupons.length === 0 && { robots: { index: false, follow: true } }),
  }
}

export default async function StoreCouponsPage({ params }: Props) {
  const data = await loadCoupons((await params).store)
  if (!data) notFound()
  const { store, coupons } = data
  const groups = groupCoupons(coupons)
  const { short, slug } = storeInfo(store)
  const now = new Date()
  const faq = storeCouponsFaq(store)
  const crumbs = breadcrumbJsonLd([
    { name: 'Inicio', path: '/' },
    { name: 'Cupones', path: '/cupones' },
    { name: short, path: storeCouponsPath(store) },
  ])
  return (
    <div className="min-h-screen bg-white font-sans text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(crumbs)} />
      <Header />
      <main className="mx-auto max-w-[1200px] px-4 pt-24 pb-16 md:px-8 md:pt-32">
        <nav aria-label="Migas de pan" className="text-sm text-muted">
          <Link href="/cupones" className="hover:text-primary hover:underline">
            Cupones
          </Link>
          {' / '}
          <span className="text-ink">{short}</span>
        </nav>
        <h1 className="mt-2 font-display text-2xl font-bold tracking-[-0.02em] md:text-[32px]">{storeCouponsHeading(store, now)}</h1>
        <p className="mt-3 max-w-[70ch] text-muted">
          {coupons.length > 0
            ? `${coupons.length === 1 ? 'Hay 1 código de descuento vigente' : `Hay ${coupons.length} códigos de descuento vigentes`} de ${short}${groups.length < coupons.length ? `, agrupados en ${groups.length} descuentos` : ''}. Están ordenados de menor a mayor compra mínima: elige el que encaje con tu carrito, pulsa el botón y pega el código al pagar.`
            : `Ahora mismo no hay códigos de descuento vigentes de ${short}. Los publicamos aquí en cuanto salen.`}
        </p>

        {coupons.length > 0 && (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {groups.map(([first, ...others]) => (
              <CouponCard key={first.id} coupon={first} others={others} />
            ))}
          </div>
        )}

        <section aria-labelledby="como-usar" className="mt-12 max-w-[70ch]">
          <h2 id="como-usar" className="font-display text-xl font-bold tracking-[-0.02em] md:text-2xl">
            Cómo usar un código de {short}
          </h2>
          <ol className="mt-4 list-decimal space-y-2 pl-5 leading-relaxed">
            {storeCouponsSteps(store).map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </section>

        <PageFaq faq={faq} />

        <div className="mt-12 flex flex-wrap gap-3">
          <Link
            href={`/tiendas/${slug}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-white px-5 text-sm font-semibold text-ink hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Chollos de {short}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link
            href="/cupones"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-white px-5 text-sm font-semibold text-ink hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Cupones de otras tiendas
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </main>
      <Footer year={now.getUTCFullYear()} stores={[store]} />
    </div>
  )
}
