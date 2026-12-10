import type { SupabaseClient } from '@supabase/supabase-js'

/** One store feed the bot downloads (view admin_catalog_feeds). */
export type CatalogFeed = {
  store: string
  products: number
  lastRunAt: string | null
  /** Error of the last download; the products listed may then be from an earlier one. */
  lastError: string | null
}

/** One in-stock product of a store feed (view admin_catalog_products). */
export type CatalogProduct = {
  id: number
  title: string
  brand: string | null
  /** What it costs now according to the feed. */
  price: number
  /** The regular price, when the feed marks the product as reduced. */
  previousPrice: number | null
  discountPct: number | null
  imageUrl: string | null
  /** The product's page in the store: the link the draft is created from. */
  url: string
}

export type CatalogSearch = { store: string; query: string; onlySale: boolean }

const LIMIT = 60

// oxlint-disable-next-line no-explicit-any
type Row = any

/** The feeds that have products, by store name. */
export async function listFeeds(client: SupabaseClient): Promise<CatalogFeed[]> {
  const { data, error } = await client.from('admin_catalog_feeds').select('store, products, last_run_at, last_error').order('store')
  if (error) throw new Error(error.message)
  return ((data ?? []) as Row[])
    .filter((r) => Number(r.products) > 0)
    .map((r) => ({ store: r.store, products: Number(r.products), lastRunAt: r.last_run_at ?? null, lastError: r.last_error ?? null }))
}

/** Words of the query, without the characters that mean something in a LIKE pattern or a PostgREST filter. */
function words(query: string): string[] {
  return query
    .replace(/[%_\\,()*]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6)
}

/** Products of one store's feed: biggest discount first, then by name. At most 60. */
export async function searchCatalog(client: SupabaseClient, { store, query, onlySale }: CatalogSearch): Promise<CatalogProduct[]> {
  let q = client
    .from('admin_catalog_products')
    .select('id, title, brand, price, sale_price, discount_pct, image_url, url')
    .eq('store', store)
  for (const word of words(query)) q = q.ilike('title', `%${word}%`)
  if (onlySale) q = q.not('sale_price', 'is', null)
  const { data, error } = await q.order('discount_pct', { ascending: false, nullsFirst: false }).order('title').limit(LIMIT)
  if (error) throw new Error(error.message)
  return ((data ?? []) as Row[]).map((r) => {
    const regular = Number(r.price)
    const sale = r.sale_price === null || r.sale_price === undefined ? null : Number(r.sale_price)
    return {
      id: Number(r.id),
      title: String(r.title ?? '').trim(),
      brand: r.brand ?? null,
      price: sale ?? regular,
      previousPrice: sale === null ? null : regular,
      discountPct: r.discount_pct === null || r.discount_pct === undefined ? null : Number(r.discount_pct),
      imageUrl: r.image_url ?? null,
      url: r.url,
    }
  })
}
