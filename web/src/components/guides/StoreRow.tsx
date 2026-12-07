import { amazonProductUrl } from '../../lib/amazonLink'
import { formatPrice, formatPriceTime } from '../../lib/format'
import { finalPrice, hasAffiliate, isRecent } from '../../lib/guides'
import { storeInfo } from '../../lib/stores'
import type { GuideCoupon, GuideStoreOffer } from '../../lib/types'
import { BuyButton } from '../BuyButton'

const NUMBER = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })

/** Coupon value in Spanish: "−10 € en 100 €", "−10 €", "−5 %"; empty when the coupon has no structured value. */
function couponValueText(coupon: GuideCoupon): string {
  if (coupon.discountAmount !== null && coupon.discountAmount > 0) {
    const base = `−${NUMBER.format(coupon.discountAmount)} €`
    return coupon.minPurchase !== null ? `${base} en ${NUMBER.format(coupon.minPurchase)} €` : base
  }
  if (coupon.discountPct !== null && coupon.discountPct > 0) return `−${NUMBER.format(coupon.discountPct)} %`
  return ''
}

/** The stored affiliate link; an Amazon row without one gets the tagged product page built from its ASIN (other stores without one are not rendered). */
function buyUrl(offer: GuideStoreOffer): string {
  if (offer.affiliateUrl) return offer.affiliateUrl
  return offer.store === 'amazon' ? amazonProductUrl(offer.externalId) : ''
}

function StoreName({ offer }: { offer: GuideStoreOffer }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="font-semibold text-ink">{storeInfo(offer.store).short}</span>
      {offer.note && <span className="text-xs text-muted">{offer.note}</span>}
    </div>
  )
}

/**
 * One store of a guide item. `cheapest`: this store has the lowest price of the item and at least one other
 * store is priced too, so the row is highlighted with «Precio más bajo».
 */
export function StoreRow({
  offer,
  now,
  cheapest = false,
  subtag,
  upcoming = false,
}: {
  offer: GuideStoreOffer
  now: Date
  cheapest?: boolean
  /** Product slug for Amazon's tracking subtag. */
  subtag?: string
  /** A launch guide's new model before its release day: the button reserves. */
  upcoming?: boolean
}) {
  if (!hasAffiliate(offer)) return null
  const store = storeInfo(offer.store)
  const reserve = upcoming ? `Reservar en ${store.short}` : undefined
  if (!isRecent(offer, now) || offer.price === null) {
    return (
      <li className="flex flex-col gap-3 rounded-xl border border-line bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
        <StoreName offer={offer} />
        {/* Same yellow button as the deal pages. */}
        <BuyButton
          url={buyUrl(offer)}
          store={offer.store}
          subtag={subtag}
          label={reserve ?? (offer.price === null ? `Ver precio en ${store.short}` : `Ver en ${store.short}`)}
          className="sm:min-h-11 sm:px-5 sm:py-2.5"
        />
      </li>
    )
  }

  const final = finalPrice(offer.price, offer.coupon, now)
  const value = offer.coupon ? couponValueText(offer.coupon) : ''
  // A coupon with a structured value that does not apply is hidden; one without a value still shows its code.
  const showCoupon = offer.coupon !== null && (value === '' || final !== null)
  return (
    <li
      className={`flex flex-col gap-3 rounded-xl border bg-card p-3 sm:flex-row sm:items-center sm:justify-between ${cheapest ? 'border-success ring-1 ring-success/30' : 'border-line'}`}
    >
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <StoreName offer={offer} />
          {cheapest && (
            <span className="rounded-lg bg-success-soft px-2 py-0.5 text-xs font-semibold text-success">Precio más bajo</span>
          )}
        </div>
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="price font-display text-xl font-bold">{formatPrice(offer.price)}</span>
          {offer.previousPrice !== null && offer.previousPrice > offer.price && (
            <s className="price text-sm text-muted">{formatPrice(offer.previousPrice)}</s>
          )}
          {offer.store === 'amazon' && offer.checkedAt && (
            <span data-testid="price-checked-at" className="text-xs text-muted">
              {`Precio a ${formatPriceTime(offer.checkedAt)}`}
            </span>
          )}
        </div>
        {offer.coupon && showCoupon && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-accent/20 px-2 py-1 font-semibold text-accent-ink">
              <code className="font-display tracking-[0.04em]">{offer.coupon.code}</code>
              {value && <span>{value}</span>}
            </span>
            {final !== null && <span className="price font-semibold text-success">{`Te queda en ${formatPrice(final)}`}</span>}
          </div>
        )}
      </div>
      <BuyButton url={buyUrl(offer)} store={offer.store}
          subtag={subtag} label={reserve} className="sm:min-h-11 sm:px-5 sm:py-2.5" />
    </li>
  )
}
