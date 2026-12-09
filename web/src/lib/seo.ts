import type { Metadata } from 'next'
import { discountPercent, formatPrice } from './format'
import { isDealIndexable } from './deals'
import { eventPath, eventYear } from './events'
import { guideCover } from './guide-covers'
import { guidePath, guideItemAnchor } from './guides'
import { storeInfo } from './stores'
import { renderCopy, pageTitle, type CopyValues } from './page-copy'
import { stripMarkdown } from './text'
import type { StoreStats } from './stores-data'
import type { Deal, Guide, PageCopy, PageCopyKind, SiteEvent } from './types'
import { PLACEHOLDER_ART } from './category-art'
import { FLAGS } from './flags'
import { SITE_URL, productPath } from './urls'

export const MAX_DESCRIPTION = 160
const MAX_PRODUCT_NAME = 150
/** Category and store pages with fewer deals than this and no editorial copy are kept out of the index. */
export const MIN_INDEXABLE_DEALS = 3

const NOINDEX = { index: false, follow: true }

/** Canonical plus the hreflang alternates (the site is Spanish-only, so every language points at the same path). */
export function withHreflang(path: string): NonNullable<Metadata['alternates']> {
  return { canonical: path, languages: { 'es-ES': path, 'x-default': path } }
}

/** Default Open Graph image; child metadata replaces the layout's `openGraph`, so pages repeat it. */
/** A deal image fit for previews and structured data: absolute, and never the generic placeholder SVG. */
function shareableImage(url: string | null): string | null {
  if (url === null || url === PLACEHOLDER_ART) return null
  return url.startsWith('/') ? SITE_URL + url : url
}

export const OG_IMAGE = { url: '/og.png', width: 1200, height: 630, alt: 'PatoBarato · El pato que caza los chollos de Amazon antes de que vuelen' }

function dealDiscount(deal: Deal): number | null {
  return deal.previousPrice !== null ? discountPercent(deal.price, deal.previousPrice) : null
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`
}

function productDescription(deal: Deal): string {
  const about = deal.description?.trim()
  if (deal.priceHidden && about) return truncate(about, MAX_DESCRIPTION)
  if (deal.priceHidden) {
    const tail = ` en ${storeInfo(deal.store).name}.${deal.coupon ? ` ${deal.coupon}.` : ''} Consulta el precio en la tienda.`
    return truncate(`${truncate(deal.title, Math.max(20, MAX_DESCRIPTION - tail.length))}${tail}`, MAX_DESCRIPTION)
  }
  const discount = dealDiscount(deal)
  const before =
    discount !== null ? ` (antes ${formatPrice(deal.previousPrice!)}, -${discount}%)` : ''
  const coupon = deal.coupon ? ` ${deal.coupon}.` : ''
  const price = deal.priceBeforeCoupon
    ? ` por ${formatPrice(deal.price)} sin cupón`
    : `: ${formatPrice(deal.price)}`
  const tail = `${price}${before} en ${storeInfo(deal.store).name}.${coupon}`
  if (about) {
    const lead = deal.priceBeforeCoupon ? `Por ${formatPrice(deal.price)} sin cupón` : `Por ${formatPrice(deal.price)}`
    return truncate(`${lead}${before} en ${storeInfo(deal.store).name}.${coupon} ${about}`, MAX_DESCRIPTION)
  }
  // The title gives way first; the tail is cut only when it alone is too long (very long coupon).
  const title = truncate(deal.title, Math.max(20, MAX_DESCRIPTION - tail.length))
  return truncate(`${title}${tail}`, MAX_DESCRIPTION)
}

function endedDescription(deal: Deal): string {
  const date = new Date(deal.publishedAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', timeZone: 'Europe/Madrid' })
  const at = deal.priceHidden ? '' : ` a ${formatPrice(deal.price)}`
  return `Esta oferta de ${storeInfo(deal.store).name} ya ha terminado. Se publicó${at} el ${date}. Mira el precio actual o las ofertas vigentes.`
}

export function productMetadata(deal: Deal, now: Date = new Date()): Metadata {
  const discount = dealDiscount(deal)
  const sinCupon = deal.priceBeforeCoupon ? ' sin cupón' : ''
  const ended = deal.status === 'ended'
  const title = ended
    ? `${deal.title} · Oferta caducada · PatoBarato`
    : deal.priceHidden
      ? `${deal.title} · Oferta en ${storeInfo(deal.store).short} · PatoBarato`
      : `${deal.title} por ${formatPrice(deal.price)}${sinCupon}${discount !== null ? ` (-${discount}%)` : ''} · PatoBarato`
  const description = ended ? endedDescription(deal) : productDescription(deal)
  const path = productPath(deal)
  const image = shareableImage(deal.imageUrl)
  const images = image ? [{ url: image, alt: deal.title }] : [OG_IMAGE]
  return {
    title,
    description,
    alternates: withHreflang(path),
    openGraph: {
      type: 'website',
      siteName: 'PatoBarato',
      locale: 'es_ES',
      url: path,
      title,
      description,
      images,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: images.map((i) => i.url),
    },
    ...(!isDealIndexable(deal, now) && { robots: NOINDEX }),
  }
}

/**
 * Product structured data, or null when the price is hidden (lib/flags.ts): Google only accepts a Product
 * with offers, a review or a rating, and the offer's price must be the one on the page, so a Product
 * without a visible price would only add errors to Search Console. The breadcrumb stays.
 */
export function productJsonLd(deal: Deal, url: string): Record<string, unknown> | null {
  if (deal.priceHidden) return null
  // Google requires an image for product results: without a real one, no Product either.
  const image = shareableImage(deal.imageUrl)
  if (!image) return null
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    // Google rejects very long names (some store titles run past 200 characters).
    name: truncate(deal.title, MAX_PRODUCT_NAME),
    url,
    // The DeepSeek description, or the page's meta description until there is one.
    description: deal.description || productDescription(deal),
    image,
    sku: deal.asin,
    ...(deal.brand && { brand: { '@type': 'Brand', name: deal.brand } }),
    ...(deal.model && { model: deal.model }),
    ...(deal.productType && { category: deal.productType }),
    offers: {
      '@type': 'Offer',
      price: deal.price.toFixed(2),
      priceCurrency: 'EUR',
      itemCondition: 'https://schema.org/NewCondition',
      availability:
        deal.status === 'ended' ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock',
      ...(deal.status === 'ended' && deal.endedAt && { priceValidUntil: deal.endedAt.slice(0, 10) }),
      // Amazon's own end of the promotion, when its API reports one.
      ...(deal.status !== 'ended' && deal.dealEndsAt && { priceValidUntil: deal.dealEndsAt.slice(0, 10) }),
      url,
      seller: { '@type': 'Organization', name: storeInfo(deal.store).name },
    },
  }
}

export type BreadcrumbItem = { name: string; path: string }

export function breadcrumbJsonLd(items: BreadcrumbItem[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: SITE_URL + item.path,
    })),
  }
}

/** Honest title/description parts from the stores with data; undefined without stores. */
function storeCopy(stores: StoreStats[]) {
  const coupons = stores.some((s) => s.coupons > 0)
  const others = stores.some((s) => s.store !== 'amazon' && (s.deals > 0 || s.coupons > 0))
  return {
    // Keywords first («chollos», «ofertas», «cupones»), the brand at the end.
    title: `${coupons ? 'Chollos, ofertas y cupones' : 'Chollos y ofertas'} de Amazon${others ? ' y otras tiendas' : ''} · PatoBarato`,
    description: `Chollos y ofertas de Amazon${others ? ' y otras tiendas' : ''}${coupons ? ', con los cupones vigentes' : ''}, seleccionados cada día por PatoBarato.`,
  }
}

/**
 * Home metadata. With `stores` (those with deals or coupons) the title mentions coupons only if some
 * store has them, and "otras tiendas" only when a non-Amazon store has data — never claim what the data
 * does not show. Without stores the layout's default title stays.
 */
export function homeMetadata(params: { stores?: StoreStats[] }): Metadata {
  const stores = params.stores ?? []
  const { title, description } = storeCopy(stores)
  return {
    ...(stores.length > 0 && { title, description, openGraph: { title, description, images: [OG_IMAGE] } }),
    alternates: withHreflang('/'),
  }
}

export type ListingMeta = {
  kind: PageCopyKind
  slug: string
  path: string
  copy: PageCopy | null
  values: CopyValues
  indexable: boolean
  /** Description used when there is no published copy. */
  fallbackDescription?: string
}

const DEFAULT_DESCRIPTION = 'Los últimos chollos cazados por PatoBarato, con su precio, el precio anterior y el cupón si lo hay.'

/** Metadata of a listing page (category, store or static): published copy first, honest defaults otherwise. */
export function listingMetadata(m: ListingMeta): Metadata {
  const title = pageTitle(m.copy, m.kind, m.slug, m.values)
  const fromCopy = m.copy ? truncate(firstSentence(renderCopy(m.copy.introMd, m.values)), MAX_DESCRIPTION) : ''
  // Copy whose sentences all needed a missing value renders empty: fall back like a page without copy.
  const description = fromCopy || (m.fallbackDescription ?? DEFAULT_DESCRIPTION)
  return {
    title,
    description,
    alternates: withHreflang(m.path),
    openGraph: { type: 'website', siteName: 'PatoBarato', locale: 'es_ES', url: m.path, title, description, images: [OG_IMAGE] },
    twitter: { card: 'summary_large_image', title, description, images: [OG_IMAGE.url] },
    ...(!m.indexable && { robots: NOINDEX }),
  }
}

/** AboutPage and Organization structured data for `/sobre-nosotros`. */
export function aboutJsonLd(url: string): Record<string, unknown>[] {
  return [
    { '@context': 'https://schema.org', '@type': 'AboutPage', name: 'Sobre PatoBarato', url },
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'PatoBarato',
      url: SITE_URL,
      ...(FLAGS.telegram && { sameAs: ['https://t.me/patobarato'] }),
    },
  ]
}

/** `/buscar`: canonical on itself; any search is `noindex`. */
export function searchMetadata(q: string | null): Metadata {
  const title = 'Buscar chollos · PatoBarato'
  const description = 'Busca un producto y compara los chollos de PatoBarato, AliExpress y las tiendas con las que trabajamos.'
  return {
    title,
    description,
    alternates: withHreflang('/buscar'),
    openGraph: { type: 'website', siteName: 'PatoBarato', locale: 'es_ES', url: '/buscar', title, description, images: [OG_IMAGE] },
    twitter: { card: 'summary_large_image', title, description, images: [OG_IMAGE.url] },
    ...(q?.trim() ? { robots: NOINDEX } : {}),
  }
}

export function firstSentence(md: string): string {
  const plain = stripMarkdown(md)
  const m = /^.*?[.!?](?=\s|$)/.exec(plain)
  return truncate(m ? m[0] : plain, MAX_DESCRIPTION)
}

export function guideMetadata(guide: Guide, indexable: boolean): Metadata {
  const title = `${guide.title} · Guías PatoBarato`
  const description = truncate(guide.subtitle ?? firstSentence(guide.introMd), MAX_DESCRIPTION)
  const path = guidePath(guide.slug)
  const cover = guideCover(guide.slug, guide.title)
  const image = cover ?? OG_IMAGE
  return {
    title,
    description,
    alternates: withHreflang(path),
    openGraph: { type: 'article', siteName: 'PatoBarato', locale: 'es_ES', url: path, title, description, images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image.url] },
    ...(!indexable && { robots: NOINDEX }),
  }
}

/** FAQPage structured data; answers are plain text. */
export function faqJsonLd(faq: { q: string; aMd: string }[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: stripMarkdown(f.aMd) },
    })),
  }
}

/** Article, ItemList (when there are products) and FAQPage (when there are questions) structured data for a guide page. */
export function guideJsonLd(guide: Guide, url: string): Record<string, unknown>[] {
  const cover = guideCover(guide.slug, guide.title)
  const org = { '@type': 'Organization', name: 'PatoBarato', url: SITE_URL }
  const data: Record<string, unknown>[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: guide.title,
      ...(guide.subtitle && { description: guide.subtitle }),
      image: SITE_URL + (cover?.url ?? OG_IMAGE.url),
      author: org,
      publisher: { ...org, logo: { '@type': 'ImageObject', url: `${SITE_URL}/logo.svg` } },
      // updated_at changes only when the guide's content is edited (or re-imported), not with prices.
      datePublished: guide.publishedAt,
      dateModified: guide.updatedAt,
      mainEntityOfPage: url,
    },
  ]
  if (guide.items.length > 0) {
    data.push({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: guide.title,
      itemListOrder: 'https://schema.org/ItemListOrderAscending',
      numberOfItems: guide.items.length,
      itemListElement: guide.items.map((it, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: it.name,
        url: `${url}#${guideItemAnchor(it)}`,
      })),
    })
  }
  if (guide.faq.length > 0) {
    data.push(faqJsonLd(guide.faq))
  }
  return data
}

function eventDescription(event: SiteEvent): string {
  return truncate(firstSentence(event.introMd), MAX_DESCRIPTION)
}

export function eventMetadata(event: SiteEvent): Metadata {
  const title = `${event.name} ${eventYear(event)}: chollos, cupones y consejos | PatoBarato`
  const description = eventDescription(event)
  const path = eventPath(event.slug)
  return {
    title,
    description,
    alternates: withHreflang(path),
    openGraph: { type: 'website', siteName: 'PatoBarato', locale: 'es_ES', url: path, title, description, images: [OG_IMAGE] },
    twitter: { card: 'summary_large_image', title, description, images: [OG_IMAGE.url] },
  }
}

/** Event structured data; null when the dates are approximate (never claim dates we are unsure of). */
export function eventJsonLd(event: SiteEvent, url: string): Record<string, unknown> | null {
  if (event.approximate) return null
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: `${event.name} ${eventYear(event)}`,
    startDate: event.startsOn,
    endDate: event.endsOn,
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
    location: { '@type': 'VirtualLocation', url },
    organizer: { '@type': 'Organization', name: 'PatoBarato', url: SITE_URL },
    description: eventDescription(event),
  }
}

/** WebSite (with sitelinks search box) and Organization structured data for the home page. */
export function siteJsonLd(): Record<string, unknown>[] {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'PatoBarato',
      url: SITE_URL,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${SITE_URL}/buscar?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'PatoBarato',
      url: SITE_URL,
      logo: `${SITE_URL}/logo.svg`,
    },
  ]
}

/** Serializes structured data for a ld+json script; "<" is escaped so text can never close the element. */
export function jsonLdScript(data: unknown) {
  return { __html: JSON.stringify(data).replace(/</g, '\\u003c') }
}

/** Metadata for the static text pages (legal, affiliate, contact). */
export function legalMetadata(
  title: string,
  path: string,
  description: string,
  { noindex = false }: { noindex?: boolean } = {},
): Metadata {
  const full = `${title} · PatoBarato`
  return {
    title: full,
    description,
    alternates: withHreflang(path),
    openGraph: { type: 'website', siteName: 'PatoBarato', locale: 'es_ES', url: path, title: full, description, images: [OG_IMAGE] },
    // <meta name="robots" content="noindex, nofollow">
    ...(noindex && { robots: { index: false, follow: false } }),
  }
}
