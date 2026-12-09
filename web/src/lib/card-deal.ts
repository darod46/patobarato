import type { Deal } from './types'

/**
 * What a deal card shows and links to. Server pages hand deals to client components (the listings, the
 * carousel, each card), and every prop is written into the page's HTML: the full `Deal` carries the product
 * description and the affiliate URL (up to 1 KB on AliExpress), which no card uses.
 */
export type CardDeal = Pick<
  Deal,
  | 'publicationId'
  | 'publishedAt'
  | 'price'
  | 'previousPrice'
  | 'coupon'
  | 'title'
  | 'imageUrl'
  | 'asin'
  | 'store'
  | 'discountPct'
  | 'isLowest'
  | 'priceBeforeCoupon'
  | 'slug'
  | 'priceHidden'
  | 'priceCheckedAt'
  | 'dealEndsAt'
>

export function toCardDeal(deal: Deal): CardDeal {
  return {
    publicationId: deal.publicationId,
    publishedAt: deal.publishedAt,
    price: deal.price,
    previousPrice: deal.previousPrice,
    coupon: deal.coupon,
    title: deal.title,
    imageUrl: deal.imageUrl,
    asin: deal.asin,
    store: deal.store,
    discountPct: deal.discountPct,
    isLowest: deal.isLowest,
    priceBeforeCoupon: deal.priceBeforeCoupon,
    ...(deal.slug != null && { slug: deal.slug }),
    ...(deal.priceHidden && { priceHidden: true }),
    ...(deal.priceCheckedAt && { priceCheckedAt: deal.priceCheckedAt }),
    ...(deal.dealEndsAt && { dealEndsAt: deal.dealEndsAt }),
  }
}

export function toCardDeals(deals: Deal[]): CardDeal[] {
  return deals.map(toCardDeal)
}
