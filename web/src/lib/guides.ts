import { slugify } from './urls'
import { discountPercent, timeAgo } from './format'
import { madridDay } from './events'
import type { GuideCoupon, GuideItem, GuideStoreOffer } from './types'

const HOUR_MS = 3_600_000
const FRESH_MS = 48 * HOUR_MS

/** Price after applying a structured coupon; null when it does not apply or yields a non-positive price. */
export function finalPrice(price: number | null, coupon: GuideCoupon | null, now: Date): number | null {
  if (price === null || coupon === null) return null
  if (coupon.expiresAt !== null && new Date(coupon.expiresAt).getTime() <= now.getTime()) return null
  if (coupon.minPurchase !== null && price < coupon.minPurchase) return null
  let result: number
  // Structured values must be positive; when both are set, the fixed amount wins over the percentage.
  if (coupon.discountAmount !== null && coupon.discountAmount > 0) result = price - coupon.discountAmount
  else if (coupon.discountPct !== null && coupon.discountPct > 0) result = price * (1 - coupon.discountPct / 100)
  else return null
  result = Math.round(result * 100) / 100
  return result > 0 ? result : null
}

/** Amazon always monetises (the web builds the tagged link from the ASIN when none is stored); any other store needs an affiliate link to be shown at all. */
export function hasAffiliate(offer: GuideStoreOffer): boolean {
  return offer.store === 'amazon' || Boolean(offer.affiliateUrl)
}

/** Checked within 48 h, no price error and a known price. */
export function isRecent(offer: GuideStoreOffer, now: Date): boolean {
  return (
    !offer.priceError &&
    offer.price !== null &&
    offer.checkedAt !== null &&
    now.getTime() - new Date(offer.checkedAt).getTime() < FRESH_MS
  )
}

/** Cheapest recent offer, comparing the coupon-adjusted price when one applies. Ties keep array order. */
export function bestOffer(
  stores: GuideStoreOffer[],
  now: Date,
): { store: string; price: number; withCoupon: boolean; offer: GuideStoreOffer } | null {
  let best: { store: string; price: number; withCoupon: boolean; offer: GuideStoreOffer } | null = null
  for (const s of stores) {
    if (!hasAffiliate(s) || !isRecent(s, now) || s.price === null) continue
    const withCoupon = finalPrice(s.price, s.coupon, now)
    const price = withCoupon ?? s.price
    if (best === null || price < best.price) best = { store: s.store, price, withCoupon: withCoupon !== null, offer: s }
  }
  return best
}

export function freshnessLabel(checkedAt: string | null, now: Date): string {
  if (checkedAt === null) return 'Precios no disponibles'
  const raw = now.getTime() - new Date(checkedAt).getTime()
  if (Number.isNaN(raw)) return 'Precios no disponibles'
  const age = Math.max(0, raw)
  if (age < FRESH_MS) return `Precios revisados ${age === 0 ? timeAgo(now.toISOString(), now) : timeAgo(checkedAt, now)}`
  return `Precios de hace ${Math.floor(age / (24 * HOUR_MS))} días`
}

export function discountPct(price: number | null, previousPrice: number | null): number | null {
  if (price === null || previousPrice === null) return null
  return discountPercent(price, previousPrice)
}

/** True when the price is at (or below) the previous historical minimum. */
export function isLowest(price: number, previousMinPrice: number | null): boolean {
  return previousMinPrice !== null && price <= previousMinPrice
}

export function guidePath(slug: string): string {
  return `/guias/${slug}`
}

/** Guides per page of the /guias listing (a multiple of 2 and 3, the grid's columns). */
export const GUIDES_PER_PAGE = 24

/** `/guias` for page 1, `/guias/pagina/{n}` after it. */
export function guidesPagePath(page: number): string {
  return page <= 1 ? '/guias' : `/guias/pagina/${page}`
}

/** Number of listing pages for `total` guides; at least 1, so an empty listing still has its first page. */
export function guidesPageCount(total: number): number {
  return Math.max(1, Math.ceil(total / GUIDES_PER_PAGE))
}

/**
 * Page numbers to show in the pagination: all of them up to 7 pages; beyond that the first, the last and the
 * current one with its neighbours, with `null` for each gap.
 */
export function pageWindow(current: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const pages = new Set([1, total, current - 1, current, current + 1].filter((p) => p >= 1 && p <= total))
  const sorted = [...pages].sort((a, b) => a - b)
  const out: (number | null)[] = []
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push(null)
    out.push(p)
  })
  return out
}

/**
 * Indexable guide: one without products (nothing to price), one whose prices are fresh, or one published in the
 * last 48 h, whose prices the bot has not checked yet (its first daily run comes after publication; until then
 * the page shows no price, so nothing on it is stale).
 */
export function isGuideIndexable(items: number, checkedAt: string | null, now: Date, publishedAt?: string | null): boolean {
  return items === 0 || hasFreshPrices(checkedAt, now) || (checkedAt === null && hasFreshPrices(publishedAt ?? null, now))
}

/** Guide prices were checked within 48 h (guides without that are served but kept out of the index). */
export function hasFreshPrices(checkedAt: string | null, now: Date): boolean {
  if (checkedAt === null) return false
  const age = now.getTime() - new Date(checkedAt).getTime()
  return !Number.isNaN(age) && age >= 0 && age < FRESH_MS
}

/**
 * Splits guide Markdown at its `## ` headings: the text before the first one (`lead`) and one section per
 * heading. A text without `## ` headings is all `lead`.
 */
export function splitSections(md: string): { lead: string; sections: { title: string; body: string }[] } {
  const parts = md.split(/^## +/m)
  const lead = parts[0].trim()
  const sections = parts.slice(1).map((part) => {
    const newline = part.indexOf('\n')
    const title = (newline < 0 ? part : part.slice(0, newline)).trim()
    const body = newline < 0 ? '' : part.slice(newline + 1).trim()
    return { title, body }
  })
  return { lead, sections }
}

/** URL-style key of a guide category label: «Tecnología» → `tecnologia`, «Gaming» → `gaming`. */
export function guideCategoryKey(category: string): string {
  return category
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
}

/** Up to `max` guides of a category page's tag (matched by `guideCategoryKey`), in the given order (newest first). */
export function guidesForCategory<T extends { category: string }>(guides: T[], tag: string, max = 3): T[] {
  return guides.filter((g) => guideCategoryKey(g.category) === tag).slice(0, max)
}

/**
 * Anchor of a guide item (its section id): the slug of its name («Soundcore Life Q30» → `soundcore-life-q30`),
 * so the ItemList URLs and any jump links are readable; `producto-N` if the name has no usable characters.
 */
export function guideItemAnchor(item: { name: string; position: number }): string {
  return slugify(item.name) || `producto-${item.position}`
}

/** True while a release date (YYYY-MM-DD) is after today in Europe/Madrid; false for null. */
export function isUpcoming(releaseDate: string | null, now: Date): boolean {
  return releaseDate !== null && releaseDate > madridDay(now)
}

/** Launch line of a launch guide: the first new model's release date and the lowest official price. */
export function launchInfo(items: GuideItem[]): { releaseDate: string; fromPrice: number | null } | null {
  const fresh = [...items].sort((a, b) => a.position - b.position).filter((i) => i.releaseDate !== null)
  if (fresh.length === 0) return null
  const prices = fresh.flatMap((i) => (i.launchPrice !== null ? [i.launchPrice] : []))
  return { releaseDate: fresh[0].releaseDate as string, fromPrice: prices.length ? Math.min(...prices) : null }
}

/** «17 de diciembre» for a YYYY-MM-DD release date. */
export function formatReleaseDay(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', timeZone: 'Europe/Madrid' })
}
