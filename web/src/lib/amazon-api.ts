import { FLAGS } from './flags'

/** Amazon's programme only lets a site show prices and photos read from its API in the last 24 hours. */
export const AMAZON_API_MAX_AGE_MS = 24 * 3_600_000

/** The `api_*` columns the web views add to Amazon rows (the bot's Creators API readings). */
export type AmazonApiColumns = {
  api_price?: number | string | null
  api_previous_price?: number | string | null
  api_image_url?: string | null
  api_checked_at?: string | null
}

export type AmazonApiData = {
  /** Null when the API reported no offer to show (out of stock, not new, price withheld). */
  price: number | null
  /** Amazon's own reference price, only when it is above `price`. */
  previousPrice: number | null
  imageUrl: string | null
  checkedAt: string
}

/**
 * What the web may show of an Amazon product: what the API reported less than 24 hours ago, or null
 * (no reading, a stale one, or FLAGS.amazonPrices off). Nothing else about Amazon's price or photo is shown.
 */
export function amazonApiData(row: AmazonApiColumns, now: number = Date.now()): AmazonApiData | null {
  if (!FLAGS.amazonPrices || !row.api_checked_at) return null
  const age = now - new Date(row.api_checked_at).getTime()
  if (!(age < AMAZON_API_MAX_AGE_MS)) return null
  const price = row.api_price == null ? null : Number(row.api_price)
  const previous = row.api_previous_price == null ? null : Number(row.api_previous_price)
  return {
    price: price !== null && price > 0 ? price : null,
    previousPrice: price !== null && previous !== null && previous > price ? previous : null,
    imageUrl: row.api_image_url || null,
    checkedAt: row.api_checked_at,
  }
}

/** Whole discount percentage between two prices, as the views compute it. */
export function discountPct(price: number, previousPrice: number | null): number | null {
  if (previousPrice === null || previousPrice <= price || price <= 0) return null
  return Math.round(((previousPrice - price) / previousPrice) * 100)
}
