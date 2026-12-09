export type Deal = {
  publicationId: number
  publishedAt: string
  price: number
  previousPrice: number | null
  coupon: string | null
  hashtags: string[]
  affiliateUrl: string
  title: string
  imageUrl: string | null
  asin: string
  country: string
  store: string
  productId: number
  /** Server-side discount percentage; null without a previous price. */
  discountPct: number | null
  /** Lowest price of earlier publications of this product; null without history. */
  previousMinPrice: number | null
  /** True only when there is history and the current price is at or below its minimum. */
  isLowest: boolean
  /** The store's price before the coupon the post advertises (AliExpress API prices). */
  priceBeforeCoupon: boolean
  /** 'ended' once the publication was marked as no longer available. */
  status: 'active' | 'ended'
  endedAt: string | null
  /** The product's URL slug, fixed when it was created (titles change, URLs must not). Absent in older data. */
  slug?: string | null
  /** The web may not show this store's prices (lib/flags.ts): `price` is 0 and every price field empty. */
  priceHidden?: boolean
  /** Brand, type of product («freidora de aire») and model, extracted by DeepSeek; absent until then. */
  brand?: string
  productType?: string
  model?: string
  /** «¿Es para ti?»: who the product suits, who it does not and what to check before buying. */
  buyNotes?: BuyNotes
  /** Amazon only: when the store's promotion ends (a lightning or limited-time deal), by its API. */
  dealEndsAt?: string
  /** Amazon only: the price shown is for Prime members. */
  primeOnly?: boolean
  /** Amazon only: when its API reported the price shown (shown next to it, as Amazon requires). */
  priceCheckedAt?: string
  /** Short product description (written by DeepSeek or by hand in the admin); null until there is one. */
  description?: string | null
  /** Product category (one of the web's category keys or `otros`); null until assigned. */
  category?: string | null
  /** The store's own product title, when `title` is the shorter name written for the web. */
  storeTitle?: string
  /** Only followed by a price alert, never published as a deal (no publication): not indexed. */
  tracked?: boolean
}

export type BuyNotes = { forWhom: string[]; notFor: string[]; check: string[] }

export type HashtagCount = { tag: string; count: number }

export type Coupon = {
  id: number
  store: string
  code: string
  title: string
  conditions: string | null
  url: string | null
  startsAt: string
  expiresAt: string | null
  /** Fixed amount off, in the store currency; null when the coupon is not an amount discount. */
  discountAmount: number | null
  /** Percentage off; null when the coupon is not a percentage discount. */
  discountPct: number | null
  /** Minimum cart value required; null when none. */
  minPurchase: number | null
  /** The event this coupon belongs to; null for general coupons. */
  eventId: number | null
}

export type GuideSummary = {
  slug: string
  title: string
  subtitle: string | null
  category: string
  author: string
  readingMinutes: number
  publishedAt: string
  updatedAt: string
  items: number
  pricesCheckedAt: string | null
  /** `lanzamiento`: a launch guide (new models with a release date against previous ones). */
  kind: 'compra' | 'lanzamiento'
}

export type GuideCoupon = {
  code: string
  title: string
  expiresAt: string | null
  discountAmount: number | null
  discountPct: number | null
  minPurchase: number | null
}

export type GuideStoreOffer = {
  store: string
  externalId: string
  url: string
  affiliateUrl: string | null
  note: string | null
  productId: number | null
  price: number | null
  previousPrice: number | null
  currency: string
  checkedAt: string | null
  priceError: boolean
  previousMinPrice: number | null
  coupon: GuideCoupon | null
}

export type GuideItem = {
  id: number
  position: number
  name: string
  award: string | null
  summaryMd: string
  pros: string[]
  cons: string[]
  specs: { label: string; value: string }[]
  imageUrl: string | null
  stores: GuideStoreOffer[]
  /** Launch guides: the new model's release date (YYYY-MM-DD); null for any other product. */
  releaseDate: string | null
  /** Official launch price in euros, when known. */
  launchPrice: number | null
}

export type Guide = Omit<GuideSummary, 'items'> & {
  introMd: string
  howToChooseMd: string
  faq: { q: string; aMd: string }[]
  items: GuideItem[]
  /** Embedded tool shown in the guide: the Neumaticos.es tyre finder, or none. */
  widget: 'neumaticos' | null
}

/** A shopping event from `web_events`. Dates are inclusive calendar days (YYYY-MM-DD) in Europe/Madrid. */
export type SiteEvent = {
  id: number
  slug: string
  name: string
  /** Store ids (see lib/stores.ts) the event is relevant for; empty when it is general. */
  stores: string[]
  startsOn: string
  endsOn: string
  /** Dates not yet announced: only the month is shown. */
  approximate: boolean
  hashtags: string[]
  aliexpressPromo: string | null
  introMd: string
  tipsMd: string
  faq: { q: string; aMd: string }[]
  updatedAt: string
}

export type EventPhase = 'before' | 'during' | 'after'

export type PageCopyKind = 'category' | 'store' | 'static'

export type PageCopy = {
  kind: PageCopyKind
  slug: string
  title: string
  h1: string
  introMd: string
  faq: { q: string; aMd: string }[]
  updatedAt: string
}
