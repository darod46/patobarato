import type { SupabaseClient } from '@supabase/supabase-js'
import { SITE_URL } from './web-links'

/** One link someone sent to @patobaratobot (view admin_alert_requests). */
export type AlertRequest = {
  id: number
  createdAt: string
  /** The price the bot read then; null when it could not read it. */
  price: number | null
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
    .select('id, created_at, price, followed_at, usuario, store, asin, slug, title, short_title, url')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(LIMIT)
  if (error) throw new Error(error.message)
  return ((data ?? []) as Row[]).map((r) => ({
    id: Number(r.id),
    createdAt: r.created_at,
    price: r.price === null || r.price === undefined ? null : Number(r.price),
    followed: r.followed_at !== null && r.followed_at !== undefined,
    user: r.usuario ?? '',
    store: r.store ?? '',
    title: (r.short_title ?? '').trim() || r.title || '',
    pageUrl: productPageUrl(r.store, r.asin, r.slug),
    storeUrl: r.url || null,
  }))
}

/** Totals for the page header. */
export function summarizeAlertRequests(rows: AlertRequest[]): { total: number; followed: number; people: number; products: number } {
  return {
    total: rows.length,
    followed: rows.filter((r) => r.followed).length,
    people: new Set(rows.map((r) => r.user)).size,
    products: new Set(rows.map((r) => `${r.store}:${r.pageUrl ?? r.title}`)).size,
  }
}
