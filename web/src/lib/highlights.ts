import type { Coupon, Deal } from './types'

/** Facts taken from the current listing for the mascot's badges; a null/false value hides its badge. */
export type HeroHighlights = {
  topDiscountPct: number | null
  topDiscountTitle: string | null
  latestCouponTitle: string | null
  hasLowest: boolean
}

/** The mascot badges (AboutBlock) only state what the first page and the coupons actually contain. */
export function heroHighlights(deals: Deal[], coupons: Coupon[]): HeroHighlights {
  let top: Deal | null = null
  for (const d of deals) {
    if (d.discountPct !== null && (top === null || d.discountPct > top.discountPct!)) top = d
  }
  return {
    topDiscountPct: top?.discountPct ?? null,
    topDiscountTitle: top?.title ?? null,
    latestCouponTitle: coupons[0]?.title ?? null,
    hasLowest: deals.some((d) => d.isLowest),
  }
}
