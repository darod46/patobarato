import type { SupabaseClient } from '@supabase/supabase-js'
import { SITE_URL } from './web-links'

/** One link someone sent to @patobaratobot (view admin_alert_requests). */
export type AlertRequest = {
  id: number
  createdAt: string
  /** The price the bot read when the link was sent (the alert's starting price); null when it could not read it. */
  price: number | null
  /** The last price the bot read for the product, and when; null without one. */
  currentPrice: number | null
  currentPriceAt: string | null
  /** Price-drop notices the bot sent this person for the product since this link, and the last one. */
  notices: number
  lastNoticeAt: string | null
  lastNoticePrice: number | null
  followed: boolean
  /** Anonymous, stable reference of the person who sent it. */
  user: string
  store: string
  title: string
  /** The product's page on the web, or null when it cannot be built. */
  pageUrl: string | null
  /** The product in its store. */
  storeUrl: string | null
}

const LIMIT = 300

// oxlint-disable-next-line no-explicit-any
type Row = any

/** Same paths as web/src/lib/urls.ts productPath (Amazon and AliExpress, the stores the bot follows). */
export function productPageUrl(store: string, asin: string | null, slug: string | null): string | null {
  if (!asin || !slug) return null
  if (store === 'amazon') return `${SITE_URL}/oferta/amazon/${slug}-${asin.toLowerCase()}`
  if (store === 'aliexpress') return `${SITE_URL}/oferta/aliexpress/${slug}-${asin}`
  return null
}

/** The links sent in the last `days` days, newest first. */
export async function listAlertRequests(client: SupabaseClient, days = 30, now: number = Date.now()): Promise<AlertRequest[]> {
  const since = new Date(now - days * 86_400_000).toISOString()
  const { data, error } = await client
    .from('admin_alert_requests')
    .select('*')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(LIMIT)
  if (error) throw new Error(error.message)
  return ((data ?? []) as Row[]).map((r) => ({
    id: Number(r.id),
    createdAt: r.created_at,
    price: r.price === null || r.price === undefined ? null : Number(r.price),
    currentPrice: r.current_price === null || r.current_price === undefined ? null : Number(r.current_price),
    currentPriceAt: r.current_price_at ?? null,
    notices: Number(r.notices ?? 0),
    lastNoticeAt: r.last_notice_at ?? null,
    lastNoticePrice: r.last_notice_price === null || r.last_notice_price === undefined ? null : Number(r.last_notice_price),
    followed: r.followed_at !== null && r.followed_at !== undefined,
    user: r.usuario ?? '',
    store: r.store ?? '',
    title: (r.short_title ?? '').trim() || r.title || '',
    pageUrl: productPageUrl(r.store, r.asin, r.slug),
    storeUrl: r.url || null,
  }))
}

/** Whole percentage the price moved since the link was sent (negative: cheaper now); null when unknown or unchanged. */
export function priceChangePct(initial: number | null, current: number | null): number | null {
  if (initial === null || current === null || initial <= 0) return null
  const pct = Math.round(((current - initial) / initial) * 100)
  return pct === 0 ? null : pct
}

/** Totals for the page header. */
export function summarizeAlertRequests(rows: AlertRequest[]): { total: number; followed: number; people: number; products: number; notices: number } {
  return {
    notices: rows.reduce((sum, r) => sum + r.notices, 0),
    total: rows.length,
    followed: rows.filter((r) => r.followed).length,
    people: new Set(rows.map((r) => r.user)).size,
    products: new Set(rows.map((r) => `${r.store}:${r.pageUrl ?? r.title}`)).size,
  }
}
