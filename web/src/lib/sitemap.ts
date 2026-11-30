import type { MetadataRoute } from 'next'
import { MIN_INDEXABLE_DEALS } from './seo'
import type { StoreStats } from './stores-data'
import { daysUntil, eventPath, eventPhase } from './events'
import type { Deal, GuideSummary, HashtagCount, PageCopy, SiteEvent } from './types'
import { guidePath, isGuideIndexable } from './guides'
import { storeFromSlug, storeInfo } from './stores'
import { storeCouponsPath } from './store-coupons'
import { productPath, tagPath } from './urls'
import { pricesVisible } from './flags'

export type DealRef = Pick<Deal, 'store' | 'asin' | 'title' | 'publishedAt'> & Partial<Pick<Deal, 'status' | 'endedAt' | 'slug'>>

/** The sitemaps listed by the index at `/sitemap.xml`, each served at `/sitemaps/{name}.xml`. */
export const SITEMAP_NAMES = ['chollos', 'paginas', 'eventos'] as const
export type SitemapName = (typeof SITEMAP_NAMES)[number]

export function isSitemapName(name: string): name is SitemapName {
  return (SITEMAP_NAMES as readonly string[]).includes(name)
}

// /aviso-legal and /privacidad are noindex, nofollow: not listed.
export const STATIC_PATHS = ['/cookies', '/afiliados', '/contacto', '/sobre-nosotros']

/**
 * Listing pages, always indexable. All but `/buscar` have an editorial copy (kind `static`, slug = path
 * without `/`) whose `updated_at` is their lastmod; `/buscar` has none and goes without lastmod.
 */
const LISTING_PATHS = ['/chollos', '/buscar', '/tiendas', '/cupones', '/guias']

const XML_HEAD = '<?xml version="1.0" encoding="UTF-8"?>'
const XMLNS = 'http://www.sitemaps.org/schemas/sitemap/0.9'

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}

function isoDate(value: string | Date): string {
  return (value instanceof Date ? value : new Date(value)).toISOString()
}

/** `<sitemapindex>` pointing at every sitemap, with its lastmod when known. */
export function buildSitemapIndex(siteUrl: string, lastmods: Partial<Record<SitemapName, Date>>): string {
  const items = SITEMAP_NAMES.map((name) => {
    const lastmod = lastmods[name]
    return `<sitemap><loc>${escapeXml(`${siteUrl}/sitemaps/${name}.xml`)}</loc>${lastmod ? `<lastmod>${isoDate(lastmod)}</lastmod>` : ''}</sitemap>`
  })
  return `${XML_HEAD}\n<sitemapindex xmlns="${XMLNS}">\n${items.join('\n')}\n</sitemapindex>\n`
}

/** `<urlset>` with loc, lastmod (ISO), changefreq and priority. */
export function buildSitemapXml(entries: MetadataRoute.Sitemap): string {
  const items = entries.map((e) => {
    let item = `<url><loc>${escapeXml(e.url)}</loc>`
    if (e.lastModified !== undefined) item += `<lastmod>${isoDate(e.lastModified)}</lastmod>`
    if (e.changeFrequency) item += `<changefreq>${e.changeFrequency}</changefreq>`
    if (e.priority !== undefined) item += `<priority>${e.priority}</priority>`
    return item + '</url>'
  })
  return `${XML_HEAD}\n<urlset xmlns="${XMLNS}">\n${items.join('\n')}${items.length ? '\n' : ''}</urlset>\n`
}

/** Days a deal without visible price (Amazon in review mode) stays in the `chollos` sitemap. */
export const HIDDEN_PRICE_SITEMAP_DAYS = 3

/**
 * Deals worth listing in the sitemap. While a store's prices are hidden (lib/flags.ts) its pages cannot get
 * product rich results, so only its active deals of the last HIDDEN_PRICE_SITEMAP_DAYS are listed: Google's
 * small crawl budget then goes to the pages with a price (AliExpress and others). The rest stay indexable.
 */
export function sitemapDeals<T extends DealRef>(deals: T[], now: Date): T[] {
  const since = now.getTime() - HIDDEN_PRICE_SITEMAP_DAYS * 86_400_000
  return deals.filter(
    (d) => pricesVisible(d.store) || (d.status !== 'ended' && new Date(d.publishedAt).getTime() >= since),
  )
}

/** `chollos` sitemap: one entry per deal page (active, or ended within the indexable window); lastmod = `endedAt ?? publishedAt`. */
export function dealEntries(deals: DealRef[], siteUrl: string): MetadataRoute.Sitemap {
  return deals.map((d) => ({
    url: siteUrl + productPath(d),
    lastModified: new Date(d.endedAt ?? d.publishedAt),
    changeFrequency: 'daily' as const,
  }))
}

/**
 * `paginas` sitemap: home, listings, indexable categories and stores, guides with fresh prices or
 * without products (the others are noindex) and static pages. `lastmod` comes from the page copy (`updated_at`) or the guide.
 */
export function pageEntries({
  siteUrl,
  tags,
  stores,
  guides,
  copies,
  now,
}: {
  siteUrl: string
  /** Reference time for the guides' price freshness. */
  now: Date
  tags: HashtagCount[]
  stores: StoreStats[]
  guides: GuideSummary[]
  copies: PageCopy[]
}): MetadataRoute.Sitemap {
  const updated = (kind: PageCopy['kind'], slug: string) => {
    const c = copies.find((x) => x.kind === kind && x.slug === slug)
    return c ? { lastModified: new Date(c.updatedAt) } : {}
  }
  const staticEntry = (path: string) => ({ url: siteUrl + path, ...updated('static', path.slice(1)) })
  // Same rule as the category page: it exists with at least one deal (404 otherwise) and is indexable only
  // with an editorial copy (promo hashtags are noindex); store hashtags redirect to the store page.
  const categoryListed = (t: HashtagCount) =>
    t.count >= 1 && storeFromSlug(t.tag) === null && copies.some((c) => c.kind === 'category' && c.slug === t.tag)
  // Same rule as the store page (spec §6): indexable with an editorial copy or with at least 3 deals.
  // Only stores known to STORES: an unknown id would be a 404.
  const storeIds = [
    ...stores.filter((s) => s.deals >= MIN_INDEXABLE_DEALS).map((s) => s.store),
    ...copies.filter((c) => c.kind === 'store').map((c) => c.slug),
  ].filter((id, i, all) => storeFromSlug(id) !== null && all.indexOf(id) === i)
  return [
    { url: `${siteUrl}/` },
    ...LISTING_PATHS.map(staticEntry),
    ...tags.filter(categoryListed).map((t) => ({ url: siteUrl + tagPath(t.tag), ...updated('category', t.tag) })),
    ...storeIds.map((id) => ({ url: `${siteUrl}/tiendas/${storeInfo(id).slug}`, ...updated('store', id) })),
    // A store's coupon page is indexable only while it has coupons (same rule as its robots).
    ...stores.filter((s) => s.coupons > 0 && storeFromSlug(s.store) !== null).map((s) => ({ url: siteUrl + storeCouponsPath(s.store) })),
    ...guides.filter((g) => isGuideIndexable(g.items, g.pricesCheckedAt, now)).map((g) => ({ url: siteUrl + guidePath(g.slug), lastModified: new Date(g.updatedAt) })),
    ...STATIC_PATHS.map(staticEntry),
  ]
}

/** `eventos` sitemap: `/eventos` (always) and each event; priority 0.9 within 60 days or during, else 0.6. */
export function eventEntries(events: SiteEvent[], siteUrl: string, now: Date): MetadataRoute.Sitemap {
  const priority = (e: SiteEvent) => {
    const days = daysUntil(e, now)
    return eventPhase(e, now) === 'during' || (days >= 0 && days <= 60) ? 0.9 : 0.6
  }
  return [
    { url: `${siteUrl}/eventos`, changeFrequency: 'weekly' as const, priority: 0.7 },
    ...events.map((e) => ({
      url: siteUrl + eventPath(e.slug),
      lastModified: new Date(e.updatedAt),
      changeFrequency: 'weekly' as const,
      priority: priority(e),
    })),
  ]
}

/** Latest of the given dates, or undefined when there is none. */
export function latest(dates: (string | Date | undefined)[]): Date | undefined {
  const times = dates.filter((d) => d !== undefined).map((d) => new Date(d).getTime()).filter((t) => Number.isFinite(t))
  return times.length ? new Date(Math.max(...times)) : undefined
}

export function buildRobots(siteUrl: string): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/'] },
    sitemap: `${siteUrl}/sitemap.xml`,
  }
}
