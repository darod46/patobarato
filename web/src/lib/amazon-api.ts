import { FLAGS } from './flags'

/** Amazon's programme only lets a site show prices and photos read from its API in the last 24 hours. */
export const AMAZON_API_MAX_AGE_MS = 24 * 3_600_000

/** The `api_*` columns the web views add to Amazon rows (the bot's Creators API readings). */
export type AmazonApiColumns = {
  api_price?: number | string | null
  api_previous_price?: number | string | null
  api_image_url?: string | null
  api_checked_at?: string | null
  api_deal_ends_at?: string | null
  api_deal_access?: string | null
}

export type AmazonApiData = {
  /** Null when the API reported no offer to show (out of stock, not new, price withheld). */
  price: number | null
  /** Amazon's own reference price, only when it is above `price`. */
  previousPrice: number | null
  imageUrl: string | null
  checkedAt: string
  /** When Amazon's promotion ends (lightning or limited-time deal); null for a plain price cut. */
  dealEndsAt: string | null
  /** The price is for Prime members only. */
  primeOnly: boolean
}

/**
 * What the web may show of an Amazon product: what the API reported less than 24 hours ago, or null
 * (no reading, a stale one, or FLAGS.amazonPrices off). Nothing else about Amazon's price or photo is shown.
 */
export function amazonApiData(row: AmazonApiColumns, now: number = Date.now()): AmazonApiData | null {
  if (!FLAGS.amazonPrices || !row.api_checked_at) return null
  const age = now - new Date(row.api_checked_at).getTime()
  if (!(age < AMAZON_API_MAX_AGE_MS)) return null
  // A promotion that has already ended: the price read while it ran is no longer Amazon's price.
  const ends = row.api_deal_ends_at ? new Date(row.api_deal_ends_at).getTime() : NaN
  const over = Number.isFinite(ends) && ends <= now
  const raw = row.api_price == null || over ? null : Number(row.api_price)
  const price = raw !== null && raw > 0 ? raw : null
  const previous = row.api_previous_price == null ? null : Number(row.api_previous_price)
  return {
    price,
    previousPrice: price !== null && previous !== null && previous > price ? previous : null,
    imageUrl: row.api_image_url || null,
    checkedAt: row.api_checked_at,
    dealEndsAt: price !== null && Number.isFinite(ends) ? row.api_deal_ends_at! : null,
    primeOnly: price !== null && row.api_deal_access === 'PRIME_EXCLUSIVE',
  }
}

/** Whole discount percentage between two prices, as the views compute it. */
export function discountPct(price: number, previousPrice: number | null): number | null {
  if (previousPrice === null || previousPrice <= price || price <= 0) return null
  return Math.round(((previousPrice - price) / previousPrice) * 100)
}
