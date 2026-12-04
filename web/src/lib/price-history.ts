import type { SupabaseClient } from '@supabase/supabase-js'
import { pricesVisible } from './flags'

/** One publication of a product: when it went out and at what price (null when the web may not show it). */
export type PricePoint = { publishedAt: string; price: number | null }

export type PriceHistorySummary = {
  count: number
  /** First publication (ISO). */
  first: string
  /** Lowest and highest published price, the earliest on ties; null without prices. */
  lowest: { price: number; at: string } | null
  highest: { price: number; at: string } | null
  /** The newest publication is at the lowest price and there are earlier ones to compare with. */
  currentIsLowest: boolean
}

/** A product's publications in a country, oldest first (web_price_history leaves out drafts). */
export async function fetchPriceHistory(
  client: SupabaseClient,
  productId: number,
  country: string,
  store: string,
): Promise<PricePoint[]> {
  const { data, error } = await client
    .from('web_price_history')
    .select('published_at,price')
    .eq('product_id', productId)
    .eq('country', country)
    .order('published_at', { ascending: true })
    .limit(100)
  if (error) throw new Error(error.message)
  const show = pricesVisible(store)
  return ((data ?? []) as { published_at: string; price: number | string | null }[]).map((r) => ({
    publishedAt: r.published_at,
    price: show && r.price !== null ? Number(r.price) : null,
  }))
}

export function summarizePriceHistory(points: PricePoint[]): PriceHistorySummary | null {
  if (points.length === 0) return null
  let lowest: PriceHistorySummary['lowest'] = null
  let highest: PriceHistorySummary['highest'] = null
  for (const p of points) {
    if (p.price === null) continue
    if (lowest === null || p.price < lowest.price) lowest = { price: p.price, at: p.publishedAt }
    if (highest === null || p.price > highest.price) highest = { price: p.price, at: p.publishedAt }
  }
  const last = points[points.length - 1]
  return {
    count: points.length,
    first: points[0].publishedAt,
    lowest,
    highest,
    currentIsLowest: points.length > 1 && lowest !== null && last.price === lowest.price,
  }
}
